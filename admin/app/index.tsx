import React from 'react';
import { Redirect } from 'expo-router';

/** Admin app entry point goes straight to Admin Login without showing a landing page. */
export default function AdminRootIndex() {
  return <Redirect href="/(auth)/login" />;
}
