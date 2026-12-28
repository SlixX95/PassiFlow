// Main-process capture gate: block an explicit managed denial or an
// unresolved managed policy; guests and unmanaged users keep the feature.
function isScreenContextBlocked(snapshot) {
  return (
    snapshot?.code === "POLICY_UNRESOLVABLE" ||
    Boolean(snapshot?.managed && snapshot?.policy?.features?.screenContextEnabled === false)
  );
}

// Main-process Voice Assistant gate: mirrors renderer isAgentAllowed().
function isAgentBlocked(snapshot) {
  return (
    snapshot?.code === "POLICY_UNRESOLVABLE" ||
    Boolean(snapshot?.managed && snapshot?.policy?.features?.agentEnabled === false)
  );
}

module.exports = { isScreenContextBlocked, isAgentBlocked };
