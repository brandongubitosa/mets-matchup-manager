/** Season from the command line; by default next season from October onward, otherwise the current one. */
export const seasonArg = () => {
  const now = new Date();
  return Number(process.argv[2]) || now.getFullYear() + (now.getMonth() >= 9 ? 1 : 0);
};
