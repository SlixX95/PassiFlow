// Connector logins and receipts are filed under an owner. Without accounts
// that is this device: a fixed id no account can have, so a login or receipt
// an account left behind is never read as the device's own.
const LOCAL_CONNECTOR_OWNER_ID = "local-device";

const LOCAL_CONNECTOR_SCOPE = Object.freeze({
  accountId: LOCAL_CONNECTOR_OWNER_ID,
  authGeneration: 0,
});

module.exports = { LOCAL_CONNECTOR_OWNER_ID, LOCAL_CONNECTOR_SCOPE };
