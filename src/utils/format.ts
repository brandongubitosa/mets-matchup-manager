export const formatGameTime = (isoString: string): string =>
  new Date(isoString).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

/** "Fernando Tatis Jr." -> "Tatis Jr." */
export const surname = (fullName: string): string => fullName.split(' ').slice(1).join(' ') || fullName;

/** "2027-04-01" -> "Apr 1" */
export const shortDate = (ymd: string, options?: Intl.DateTimeFormatOptions): string => {
  const [year, month, day] = ymd.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...options });
};

/** "National League East" -> "NL East" */
export const divisionShort = (division: string): string =>
  division.replace('National League', 'NL').replace('American League', 'AL');
