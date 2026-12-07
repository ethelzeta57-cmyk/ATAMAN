// Returns the real client IP, honoring proxy headers (Render / Netlify / Cloudflare).
export default async (req) => {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const ip = forwarded.split(',')[0].trim()
    || req.headers.get('x-real-ip')
    || req.headers.get('x-nf-client-connection-ip')
    || req.headers.get('cf-connecting-ip')
    || '';
  return new Response(JSON.stringify({ ip }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
};
