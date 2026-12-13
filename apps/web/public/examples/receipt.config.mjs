// Run with vlint in a fresh directory that has fixture/receipt.html.
export default {
  app: { static: "fixture" },
  views: ["narrow", "phone"],
  states: {
    receipt: "/receipt.html",
    fitted: "/receipt.html#fit",
  },
};
