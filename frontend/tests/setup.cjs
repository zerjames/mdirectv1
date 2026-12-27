const stack = require('./stack.cjs');
module.exports = async () => {
  await stack.start();
  return async () => { await stack.stop(); };
};
