export const formatGameTime = (isoString: string): string =>
  new Date(isoString).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
