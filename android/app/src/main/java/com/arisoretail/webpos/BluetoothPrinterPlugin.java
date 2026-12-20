package com.arisoretail.webpos;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.os.Build;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.OutputStream;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "BluetoothPrinter",
    permissions = {
        @Permission(
            alias = "bluetooth",
            strings = {
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_SCAN
            }
        )
    }
)
public class BluetoothPrinterPlugin extends Plugin {

    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private BluetoothSocket activeSocket = null;
    private String activeAddress = null;

    private boolean hasBluetoothPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        return getPermissionState("bluetooth") == PermissionState.GRANTED;
    }

    @PluginMethod
    public void getPairedDevices(PluginCall call) {
        if (!hasBluetoothPermission()) {
            requestPermissionForAlias("bluetooth", call, "bluetoothPermsForDevices");
            return;
        }
        returnPairedDevices(call);
    }

    @PermissionCallback
    private void bluetoothPermsForDevices(PluginCall call) {
        if (hasBluetoothPermission()) {
            returnPairedDevices(call);
        } else {
            call.reject("Bluetooth permission is required to scan paired printers.");
        }
    }

    @SuppressLint("MissingPermission")
    private void returnPairedDevices(PluginCall call) {
        BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
        if (adapter == null) {
            call.reject("Bluetooth is not supported on this device.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Bluetooth is turned OFF. Please enable Bluetooth in Android Settings.");
            return;
        }

        Set<BluetoothDevice> bonded = adapter.getBondedDevices();
        JSArray list = new JSArray();
        if (bonded != null) {
            for (BluetoothDevice dev : bonded) {
                JSObject obj = new JSObject();
                obj.put("name", dev.getName() != null ? dev.getName() : "Bluetooth Printer");
                obj.put("address", dev.getAddress());
                list.put(obj);
            }
        }
        JSObject ret = new JSObject();
        ret.put("devices", list);
        call.resolve(ret);
    }

    @PluginMethod
    public void printBase64(PluginCall call) {
        if (!hasBluetoothPermission()) {
            requestPermissionForAlias("bluetooth", call, "bluetoothPermsForPrint");
            return;
        }
        executePrint(call);
    }

    @PermissionCallback
    private void bluetoothPermsForPrint(PluginCall call) {
        if (hasBluetoothPermission()) {
            executePrint(call);
        } else {
            call.reject("Bluetooth permission is required to print.");
        }
    }

    @SuppressLint("MissingPermission")
    private void executePrint(PluginCall call) {
        final String address = call.getString("address");
        final String dataBase64 = call.getString("dataBase64");

        if (address == null || address.trim().isEmpty()) {
            call.reject("Bluetooth printer MAC address is required.");
            return;
        }
        if (dataBase64 == null || dataBase64.isEmpty()) {
            call.reject("Empty print payload.");
            return;
        }

        final byte[] bytes;
        try {
            bytes = Base64.decode(dataBase64, Base64.DEFAULT);
        } catch (Exception e) {
            call.reject("Invalid base64 print data: " + e.getMessage());
            return;
        }

        executor.execute(() -> {
            try {
                BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
                if (adapter == null || !adapter.isEnabled()) {
                    call.reject("Bluetooth is turned OFF.");
                    return;
                }

                if (activeSocket == null || !activeSocket.isConnected() || !address.equalsIgnoreCase(activeAddress)) {
                    closeActiveSocket();
                    try { adapter.cancelDiscovery(); } catch (Exception ignored) {}

                    BluetoothDevice device = adapter.getRemoteDevice(address.trim());
                    BluetoothSocket socket = null;
                    try {
                        socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
                        socket.connect();
                    } catch (Exception primaryEx) {
                        if (socket != null) {
                            try { socket.close(); } catch (Exception ignored) {}
                        }
                        socket = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID);
                        socket.connect();
                    }
                    activeSocket = socket;
                    activeAddress = address.trim();
                }

                OutputStream out = activeSocket.getOutputStream();
                int chunkSize = 512;
                for (int offset = 0; offset < bytes.length; offset += chunkSize) {
                    int len = Math.min(chunkSize, bytes.length - offset);
                    out.write(bytes, offset, len);
                    out.flush();
                    if (offset + chunkSize < bytes.length) {
                        Thread.sleep(10);
                    }
                }

                JSObject ret = new JSObject();
                ret.put("success", true);
                call.resolve(ret);
            } catch (Exception ex) {
                closeActiveSocket();
                call.reject("Bluetooth print failed: " + ex.getMessage());
            }
        });
    }

    private void closeActiveSocket() {
        if (activeSocket != null) {
            try { activeSocket.close(); } catch (Exception ignored) {}
            activeSocket = null;
        }
        activeAddress = null;
    }

    @Override
    protected void handleOnDestroy() {
        closeActiveSocket();
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}

