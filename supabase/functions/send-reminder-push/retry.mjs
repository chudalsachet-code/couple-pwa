// Retry delays after failed delivery attempts. The fifth attempt is terminal.
export function retryDelaySeconds(attempts) {
  const delays = [30, 60, 120, 240];
  if (!Number.isInteger(attempts) || attempts < 1 || attempts >= 5) return null;
  return delays[attempts - 1];
}
