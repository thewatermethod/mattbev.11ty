module.exports = {
  tags: ["posts"],
  layout: "layouts/post.njk",
  eleventyComputed: {
    layout: (data) =>
      data.type === "link" ? "layouts/link.njk" : "layouts/post.njk",
  },
};
