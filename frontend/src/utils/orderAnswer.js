// Empty positions stay explicit so a drop never moves another answer.
export function placeOrderToken(value, tokenId, slotCount, targetIndex) {
  const next = Array.from({ length: slotCount }, (_, index) => value[index] ?? null);
  const index = targetIndex ?? next.findIndex((id) => id === null);
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= slotCount ||
    next[index] !== null ||
    next.includes(tokenId)
  )
    return next;
  next[index] = tokenId;
  return next;
}
