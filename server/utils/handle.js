// Runs work(req) and sends what it returns: { status?, ...body }.
const handle = (message, work) => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { status, ...body } = await work(req);
    return res.status(status || 200).json(body);
  } catch (error) {
    console.error(`${req.method} ${req.baseUrl}:`, error);
    return res.status(500).json({ message });
  }
};

function memberOnly(req, res, next) {
  if (req.user?.role === 'user') return next();
  return res.status(403).json({ message: 'This is for members. Sign in with your member account.' });
}

module.exports = { handle, memberOnly };
