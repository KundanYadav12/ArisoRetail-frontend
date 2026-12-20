/**
 * Bluetooth ESC/POS Thermal Printer Service
 * - Inside Capacitor Android APK: uses native BluetoothPrinterPlugin (Bluetooth Classic SPP RFCOMM)
 * - In Chrome / Edge web browser: uses Web Bluetooth (navigator.bluetooth)
 */

const BT_STORAGE_KEY = 'ARISO_BT_PRINTER';

const KNOWN_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb'
];

const PREFERRED_CHAR_UUIDS = new Set([
  '00002af1-0000-1000-8000-00805f9b34fb',
  '0000ff02-0000-1000-8000-00805f9b34fb',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
  '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
  'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  '0000ae01-0000-1000-8000-00805f9b34fb',
  '0000ffe1-0000-1000-8000-00805f9b34fb'
]);

let activeDevice = null;
let activeCharacteristic = null;

export function isNativeAndroidBluetooth() {
  return Boolean(
    typeof window !== 'undefined' &&
    window.Capacitor &&
    typeof window.Capacitor.isNativePlatform === 'function' &&
    window.Capacitor.isNativePlatform() &&
    window.Capacitor.Plugins?.BluetoothPrinter
  );
}

export function isWebBluetoothSupported() {
  return isNativeAndroidBluetooth() || (typeof navigator !== 'undefined' && Boolean(navigator.bluetooth));
}

export function getPairedBluetoothPrinter() {
  try {
    const raw = localStorage.getItem(BT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export function savePairedBluetoothPrinter(info) {
  try {
    localStorage.setItem(BT_STORAGE_KEY, JSON.stringify(info));
  } catch (_) {}
}

export function isBluetoothPrinterConnected() {
  if (isNativeAndroidBluetooth()) {
    return Boolean(getPairedBluetoothPrinter()?.address || getPairedBluetoothPrinter()?.id);
  }
  return Boolean(activeDevice?.gatt?.connected && activeCharacteristic);
}

export async function getNativePairedBluetoothDevices() {
  if (!isNativeAndroidBluetooth()) {
    throw new Error('Native Bluetooth plugin is only available in the Android app.');
  }
  const res = await window.Capacitor.Plugins.BluetoothPrinter.getPairedDevices();
  return res?.devices || [];
}

async function resolveWritableCharacteristic(device) {
  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let fallbackChar = null;
  for (const service of services) {
    let chars = [];
    try {
      chars = await service.getCharacteristics();
    } catch (_) {
      continue;
    }
    for (const ch of chars) {
      const canWrite = ch.properties?.writeWithoutResponse || ch.properties?.write;
      if (!canWrite) continue;
      if (PREFERRED_CHAR_UUIDS.has(ch.uuid.toLowerCase())) {
        return ch;
      }
      if (!fallbackChar) {
        fallbackChar = ch;
      }
    }
  }

  if (!fallbackChar) {
    throw new Error('No writable Bluetooth print characteristic found on this device.');
  }
  return fallbackChar;
}

function attachDisconnectListener(device) {
  if (!device || device._arisoDisconnectBound) return;
  device._arisoDisconnectBound = true;
  device.addEventListener('gattserverdisconnected', () => {
    activeCharacteristic = null;
  });
}

export async function pairAndConnectBluetoothPrinter() {
  if (isNativeAndroidBluetooth()) {
    const devices = await getNativePairedBluetoothDevices();
    if (!devices.length) {
      throw new Error('No paired Bluetooth printers found. Please pair your printer in Android Bluetooth Settings first.');
    }
    const chosen = devices[0];
    const info = { id: chosen.address, address: chosen.address, name: chosen.name || 'Bluetooth Printer' };
    savePairedBluetoothPrinter(info);
    return info;
  }

  if (typeof navigator === 'undefined' || !navigator.bluetooth) {
    throw new Error('Web Bluetooth is not supported in this browser. Use Google Chrome, Microsoft Edge, or the Android app.');
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: KNOWN_PRINTER_SERVICES
  });

  attachDisconnectListener(device);
  const characteristic = await resolveWritableCharacteristic(device);

  activeDevice = device;
  activeCharacteristic = characteristic;

  const info = {
    id: device.id,
    address: device.id,
    name: device.name || 'Bluetooth Thermal Printer'
  };
  savePairedBluetoothPrinter(info);

  return info;
}

async function ensureBluetoothCharacteristic() {
  if (activeDevice?.gatt?.connected && activeCharacteristic) {
    return activeCharacteristic;
  }

  if (activeDevice) {
    activeCharacteristic = await resolveWritableCharacteristic(activeDevice);
    return activeCharacteristic;
  }

  const saved = getPairedBluetoothPrinter();
  if (saved && typeof navigator !== 'undefined' && navigator.bluetooth && typeof navigator.bluetooth.getDevices === 'function') {
    const devices = await navigator.bluetooth.getDevices();
    const match = devices.find((d) => d.id === saved.id || (saved.name && d.name === saved.name));
    if (match) {
      attachDisconnectListener(match);
      activeDevice = match;
      activeCharacteristic = await resolveWritableCharacteristic(match);
      return activeCharacteristic;
    }
  }

  throw new Error('No Bluetooth printer connected. Pair your Bluetooth printer in Admin Panel > Printers first.');
}

function escPosStringToBytes(rawEscPos) {
  const len = rawEscPos.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = rawEscPos.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function escPosStringToBase64(rawEscPos) {
  let binary = '';
  for (let i = 0; i < rawEscPos.length; i++) {
    binary += String.fromCharCode(rawEscPos.charCodeAt(i) & 0xff);
  }
  return btoa(binary);
}

export async function printEscPosViaBluetooth(rawEscPosString, printerAddressOverride = null) {
  if (!rawEscPosString || typeof rawEscPosString !== 'string') {
    throw new Error('Empty ESC/POS payload.');
  }

  if (isNativeAndroidBluetooth()) {
    const saved = getPairedBluetoothPrinter();
    const address = (printerAddressOverride || saved?.address || saved?.id || '').trim();
    if (!address) {
      throw new Error('No Bluetooth printer MAC address selected. Open Admin Panel > Printers and Scan & Pair.');
    }
    const dataBase64 = escPosStringToBase64(rawEscPosString);
    await window.Capacitor.Plugins.BluetoothPrinter.printBase64({ address, dataBase64 });
    return true;
  }

  const char = await ensureBluetoothCharacteristic();
  const bytes = escPosStringToBytes(rawEscPosString);
  const chunkSize = 100;

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.slice(offset, offset + chunkSize);
    if (char.properties?.writeWithoutResponse && typeof char.writeValueWithoutResponse === 'function') {
      await char.writeValueWithoutResponse(chunk);
    } else {
      await char.writeValue(chunk);
    }
    if (offset + chunkSize < bytes.length) {
      await new Promise((r) => setTimeout(r, 15));
    }
  }

  return true;
}
