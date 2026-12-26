const slugify = require("slugify");

module.exports = function bookSlug(title) {
  const slug = slugify(title, { lower: true, strict: true });
  if (!slug) {
    throw new Error(`Cannot generate a book filename from ${JSON.stringify(title)}`);
  }
  return slug;
};
