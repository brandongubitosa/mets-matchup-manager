// FanGraphs blocks plain HTTP clients, so pages are fetched through String (usestring.ai).
// Optional: STRING_API_KEY env var (keyless works within String's free daily allowance: 30 credits).

const headers = { 'Content-Type': 'application/json' };
if (process.env.STRING_API_KEY) headers.Authorization = `Bearer ${process.env.STRING_API_KEY}`;

/** Every data set embedded in a FanGraphs page (its Next.js query cache). */
export const fetchPageData = async (url) => {
  const res = await fetch('https://request.usestring.ai/v1/fetch', {
    method: 'POST',
    headers,
    body: JSON.stringify({ url, format: 'raw' }),
  });
  if (!res.ok) throw new Error(`${url}: String fetch failed ${res.status} ${await res.text()}`);
  const match = (await res.text()).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) throw new Error(`${url}: __NEXT_DATA__ not found; page layout may have changed`);
  const queries = JSON.parse(match[1])?.props?.pageProps?.dehydratedState?.queries ?? [];
  return queries.map((q) => q?.state?.data);
};
