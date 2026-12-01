import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

const FIREBASE_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body { margin: 0; padding: 16px; background: #ffffff; font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; }
    #recaptcha-container { margin-top: 12px; }
  </style>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js"></script>
</head>
<body>
  <div id="status" style="font-size:14px;color:#334155;">Verifying security...</div>
  <div id="recaptcha-container"></div>
  <script>
    var firebaseConfig = {
      apiKey: "AIzaSyC4ZPSAJcbb7xHzPdWlmqNo0yX2rnLeIgo",
      authDomain: "farmsking-510606.firebaseapp.com",
      projectId: "farmsking-510606",
      storageBucket: "farmsking-510606.firebasestorage.app",
      messagingSenderId: "742233980320",
      appId: "1:742233980320:web:baebebe2a59b7a4857b8c5"
    };
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    var auth = firebase.auth();
    window.__confirmationResult = null;
    window.__verifier = null;

    function post(obj) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(obj));
      }
    }

    window.__sendOtp = function(fullPhone) {
      try {
        if (window.__verifier) {
          try { window.__verifier.clear(); } catch (e) {}
          window.__verifier = null;
        }
        var container = document.getElementById('recaptcha-container');
        container.innerHTML = '';
        window.__verifier = new firebase.auth.RecaptchaVerifier('recaptcha-container', {
          size: 'invisible',
          callback: function() {},
          'expired-callback': function() {
            post({ type: 'ERROR', code: 'auth/captcha-check-failed', message: 'Verification expired. Please try again.' });
          }
        });
        auth.signInWithPhoneNumber(fullPhone, window.__verifier)
          .then(function(confirmationResult) {
            window.__confirmationResult = confirmationResult;
            post({ type: 'OTP_SENT' });
          })
          .catch(function(err) {
            post({ type: 'ERROR', code: err && err.code ? err.code : 'auth/internal-error', message: err && err.message ? err.message : 'Failed to send SMS OTP.' });
          });
      } catch (err) {
        post({ type: 'ERROR', code: 'auth/internal-error', message: err && err.message ? err.message : 'Failed to initialize OTP.' });
      }
    };

    window.__confirmOtp = function(code) {
      if (!window.__confirmationResult) {
        post({ type: 'VERIFY_ERROR', code: 'auth/code-expired', message: 'Verification session expired. Please request a new OTP.' });
        return;
      }
      window.__confirmationResult.confirm(code)
        .then(function(cred) {
          return cred.user.getIdToken();
        })
        .then(function(idToken) {
          post({ type: 'OTP_VERIFIED', idToken: idToken });
        })
        .catch(function(err) {
          post({ type: 'VERIFY_ERROR', code: err && err.code ? err.code : 'auth/invalid-verification-code', message: err && err.message ? err.message : 'Incorrect OTP code.' });
        });
    };

    post({ type: 'READY' });
  </script>
</body>
</html>`;

type PendingResolver<T> = { resolve: (v: T) => void; reject: (e: any) => void } | null;

let bridgeController: {
  sendOtp: (fullPhone: string) => Promise<void>;
  confirmOtp: (code: string) => Promise<{ idToken: string }>;
} | null = null;

export async function sendNativeFirebaseOtp(fullPhone: string): Promise<void> {
  if (!bridgeController) {
    throw new Error('Firebase Phone Auth bridge is not mounted.');
  }
  return bridgeController.sendOtp(fullPhone);
}

export async function confirmNativeFirebaseOtp(code: string): Promise<{ idToken: string }> {
  if (!bridgeController) {
    throw new Error('Firebase Phone Auth bridge is not mounted.');
  }
  return bridgeController.confirmOtp(code);
}

/**
 * Invisible/on-demand WebView bridge for Firebase Phone Auth on Android/iOS.
 * Uses baseUrl https://farmsking.in so Firebase RecaptchaVerifier & signInWithPhoneNumber
 * send real SMS OTPs on native mobile apps just like on web.
 */
export function FirebaseRecaptchaBridge() {
  const webViewRef = useRef<WebView>(null);
  const readyRef = useRef(false);
  const pendingPhoneRef = useRef<string | null>(null);
  const sendResolverRef = useRef<PendingResolver<void>>(null);
  const verifyResolverRef = useRef<PendingResolver<{ idToken: string }>>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    bridgeController = {
      sendOtp: (fullPhone: string) =>
        new Promise<void>((resolve, reject) => {
          sendResolverRef.current = { resolve, reject };
          setVisible(true);
          if (readyRef.current && webViewRef.current) {
            webViewRef.current.injectJavaScript(`window.__sendOtp(${JSON.stringify(fullPhone)}); true;`);
          } else {
            pendingPhoneRef.current = fullPhone;
          }
          setTimeout(() => {
            if (sendResolverRef.current) {
              const r = sendResolverRef.current;
              sendResolverRef.current = null;
              setVisible(false);
              r.reject({ code: 'auth/internal-error', message: 'OTP verification timed out.' });
            }
          }, 25000);
        }),
      confirmOtp: (code: string) =>
        new Promise<{ idToken: string }>((resolve, reject) => {
          verifyResolverRef.current = { resolve, reject };
          if (!webViewRef.current) {
            verifyResolverRef.current = null;
            reject({ code: 'auth/internal-error', message: 'Verification session unavailable.' });
            return;
          }
          webViewRef.current.injectJavaScript(`window.__confirmOtp(${JSON.stringify(code)}); true;`);
          setTimeout(() => {
            if (verifyResolverRef.current) {
              const r = verifyResolverRef.current;
              verifyResolverRef.current = null;
              r.reject({ code: 'auth/internal-error', message: 'OTP verification timed out.' });
            }
          }, 20000);
        }),
    };

    return () => {
      bridgeController = null;
    };
  }, []);

  if (Platform.OS === 'web') return null;

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data || '{}');
      if (msg.type === 'READY') {
        readyRef.current = true;
        if (pendingPhoneRef.current && webViewRef.current) {
          const ph = pendingPhoneRef.current;
          pendingPhoneRef.current = null;
          webViewRef.current.injectJavaScript(`window.__sendOtp(${JSON.stringify(ph)}); true;`);
        }
      } else if (msg.type === 'OTP_SENT') {
        setVisible(false);
        const r = sendResolverRef.current;
        sendResolverRef.current = null;
        r?.resolve();
      } else if (msg.type === 'ERROR') {
        setVisible(false);
        const r = sendResolverRef.current;
        sendResolverRef.current = null;
        r?.reject({ code: msg.code, message: msg.message });
      } else if (msg.type === 'OTP_VERIFIED') {
        const r = verifyResolverRef.current;
        verifyResolverRef.current = null;
        r?.resolve({ idToken: msg.idToken });
      } else if (msg.type === 'VERIFY_ERROR') {
        const r = verifyResolverRef.current;
        verifyResolverRef.current = null;
        r?.reject({ code: msg.code, message: msg.message });
      }
    } catch {}
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Sending SMS OTP</Text>
            <TouchableOpacity
              onPress={() => {
                setVisible(false);
                if (sendResolverRef.current) {
                  const r = sendResolverRef.current;
                  sendResolverRef.current = null;
                  r.reject({ code: 'auth/cancelled-popup-request', message: 'Verification cancelled.' });
                }
              }}
            >
              <Text style={styles.cancel}>Cancel</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.webWrap}>
            <ActivityIndicator size="small" color="#16a34a" style={styles.loader} />
            <WebView
              ref={webViewRef}
              originWhitelist={['*']}
              source={{ html: FIREBASE_HTML, baseUrl: 'https://farmsking.in' }}
              javaScriptEnabled
              domStorageEnabled
              onMessage={handleMessage}
              style={styles.webview}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  cancel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#dc2626',
  },
  webWrap: {
    height: 160,
    backgroundColor: '#ffffff',
    position: 'relative',
  },
  loader: {
    position: 'absolute',
    top: 20,
    alignSelf: 'center',
    zIndex: 1,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
