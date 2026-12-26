const { readSnapshot, refreshCurrentlyReading } = require("../lib/currentlyReading");

module.exports = async () => {
  if (process.env.SKIP_STORYGRAPH === "true") {
    return readSnapshot();
  }

  try {
    return await refreshCurrentlyReading();
  } catch (error) {
    console.warn(
      `Could not refresh currently reading: ${error.message}. Using saved snapshot.`,
    );
    return readSnapshot();
  }
};
