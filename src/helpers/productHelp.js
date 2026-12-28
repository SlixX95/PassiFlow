const { bundledHelp } = require("./productHelpFallback");
const topics = require("../config/productHelpTopics.json");

// Help ships with the app; no question or topic leaves the device.
function lookupProductHelp({ topic, page } = {}) {
  if (!Object.hasOwn(topics, topic) || (page !== undefined && !topics[topic].paths.includes(page)))
    throw new Error(
      "Invalid help request: use an exact path returned for this topic, including its leading slash and without .mdx. Stop retrying the path; request the topic essentials instead."
    );
  return bundledHelp(topic, "unavailable");
}

function registerProductHelpIpc({ ipcMain, getBasics }) {
  ipcMain.handle("product-help-basics", () => getBasics());
  ipcMain.handle("product-help", (_event, _id, input) => lookupProductHelp(input ?? {}));
}

module.exports = { lookupProductHelp, registerProductHelpIpc };
