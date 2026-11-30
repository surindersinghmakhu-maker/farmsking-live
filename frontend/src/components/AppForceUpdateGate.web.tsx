import React from 'react';

/**
 * Web no-op for AppForceUpdateGate so Metro Web never bundles native Play Core modules.
 */
export function AppForceUpdateGate() {
  return null;
}
