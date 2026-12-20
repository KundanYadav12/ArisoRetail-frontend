import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, IconButton, Typography } from '@mui/material';
import { Plus, Minus, Trash2 } from 'lucide-react';

function getItemKey(item, idx) {
  if (item.serial_number) return `sn-${item.serial_number}`;
  return `prod-${item.product_id || item.id || item.name}-${item.is_weight_based ? idx : (item.rate_overridden ? `ovr-${idx}` : 'std')}`;
}

const ScannerLiveCartList = React.memo(function ScannerLiveCartList({
  cartItems = [],
  onUpdateQty,
  onRemoveItem
}) {
  const [flashKey, setFlashKey] = useState(null);
  const prevStateRef = useRef(new Map());
  const touchOrderRef = useRef(new Map());
  const seqRef = useRef(0);
  const flashTimerRef = useRef(null);

  // Track newest added / incremented items so they appear at the top and flash green for ~600ms
  useEffect(() => {
    const prevMap = prevStateRef.current;
    const nextMap = new Map();
    let newestKey = null;

    cartItems.forEach((item, idx) => {
      const key = getItemKey(item, idx);
      const qty = parseFloat(item.quantity || 1);
      nextMap.set(key, qty);

      const prevQty = prevMap.get(key);
      if (prevQty === undefined || qty > prevQty) {
        seqRef.current += 1;
        touchOrderRef.current.set(key, seqRef.current);
        newestKey = key;
      } else if (!touchOrderRef.current.has(key)) {
        seqRef.current += 1;
        touchOrderRef.current.set(key, seqRef.current);
      }
    });

    prevStateRef.current = nextMap;

    if (newestKey) {
      setFlashKey(newestKey);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      flashTimerRef.current = setTimeout(() => {
        setFlashKey(null);
      }, 600);
    }
  }, [cartItems]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const orderedRows = useMemo(() => {
    return cartItems
      .map((item, originalIndex) => {
        const key = getItemKey(item, originalIndex);
        const order = touchOrderRef.current.get(key) ?? originalIndex;
        return { item, originalIndex, key, order };
      })
      .sort((a, b) => b.order - a.order);
  }, [cartItems]);

  if (cartItems.length === 0) {
    return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: 2
        }}
      >
        <Typography variant="body2" sx={{ color: '#64748B', fontWeight: 600, fontSize: '0.85rem' }}>
          Scan an item to add it
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        px: 1.25,
        py: 0.75,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.75
      }}
    >
      {orderedRows.map(({ item, originalIndex, key }) => {
        const unitPrice = parseFloat(
          item.price !== undefined && item.price !== null ? item.price : (item.unit_price || 0)
        );
        const qty = item.is_weight_based
          ? `${item.displayWeight || item.item_weight} ${item.unit || 'kg'}`
          : (parseInt(item.quantity, 10) || 1);
        const lineTotal = parseFloat(
          item.total_price || (unitPrice * (parseFloat(item.quantity) || 1))
        );
        const codeText = item.serial_number
          ? `SN: ${item.serial_number}`
          : (item.barcode || item.sku || '');
        const isFlashing = flashKey === key;

        return (
          <Box
            key={key}
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              px: 1.25,
              py: 0.85,
              borderRadius: 2,
              bgcolor: isFlashing ? 'rgba(16, 185, 129, 0.22)' : '#1E293B',
              border: isFlashing ? '1px solid #10B981' : '1px solid #334155',
              transition: 'background-color 0.45s ease, border-color 0.45s ease',
              flexShrink: 0
            }}
          >
            {/* Name, Code/Serial & Unit Price */}
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography
                variant="body2"
                sx={{
                  color: '#F8FAFC',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {item.name}
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color: '#94A3B8',
                  fontSize: '0.7rem',
                  display: 'block',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {codeText ? `${codeText} • ` : ''}₹{unitPrice.toFixed(2)}/{item.unit || 'pcs'}
              </Typography>
            </Box>

            {/* Qty Stepper (min 40px touch targets) */}
            {!item.is_weight_based && !item.serial_number && onUpdateQty ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}>
                <IconButton
                  onClick={() => onUpdateQty(originalIndex, -1)}
                  aria-label={`Decrease quantity of ${item.name}`}
                  sx={{
                    minWidth: 40,
                    minHeight: 40,
                    width: 40,
                    height: 40,
                    borderRadius: 1.5,
                    bgcolor: '#0F172A',
                    color: '#E2E8F0',
                    border: '1px solid #334155',
                    '&:hover': { bgcolor: '#334155' }
                  }}
                >
                  <Minus size={15} />
                </IconButton>
                <Typography
                  sx={{
                    minWidth: 24,
                    textAlign: 'center',
                    color: '#F8FAFC',
                    fontWeight: 800,
                    fontSize: '0.85rem'
                  }}
                >
                  {qty}
                </Typography>
                <IconButton
                  onClick={() => onUpdateQty(originalIndex, 1)}
                  aria-label={`Increase quantity of ${item.name}`}
                  sx={{
                    minWidth: 40,
                    minHeight: 40,
                    width: 40,
                    height: 40,
                    borderRadius: 1.5,
                    bgcolor: '#0F172A',
                    color: '#E2E8F0',
                    border: '1px solid #334155',
                    '&:hover': { bgcolor: '#334155' }
                  }}
                >
                  <Plus size={15} />
                </IconButton>
              </Box>
            ) : (
              <Typography sx={{ color: '#CBD5E1', fontWeight: 700, fontSize: '0.78rem', px: 0.75, flexShrink: 0 }}>
                {qty}
              </Typography>
            )}

            {/* Line Total */}
            <Typography
              sx={{
                color: '#10B981',
                fontWeight: 800,
                fontSize: '0.82rem',
                minWidth: 54,
                textAlign: 'right',
                flexShrink: 0
              }}
            >
              ₹{lineTotal.toFixed(2)}
            </Typography>

            {/* Remove Icon (min 40px touch target) */}
            {onRemoveItem && (
              <IconButton
                onClick={() => onRemoveItem(originalIndex)}
                aria-label={`Remove ${item.name} from cart`}
                sx={{
                  minWidth: 40,
                  minHeight: 40,
                  width: 40,
                  height: 40,
                  borderRadius: 1.5,
                  color: '#F87171',
                  '&:hover': { bgcolor: 'rgba(239, 68, 68, 0.15)' }
                }}
              >
                <Trash2 size={16} />
              </IconButton>
            )}
          </Box>
        );
      })}
    </Box>
  );
});

export default ScannerLiveCartList;

