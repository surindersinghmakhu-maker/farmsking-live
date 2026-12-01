import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

const FIREBASE_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 12px; background: #ffffff; font-family: -apple-system, BlinkMacSystemFont, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; min-height: 100vh; }
    #status { font-size: 13px; color: #334155; margin-bottom: 10px; text-align: center; font-weight: 500; }
    #recaptcha-container { display: flex; justify-content: center; width: 100%; }
  </style>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js"></script>
</head>
<body>
  <div id="status">Preparing security check...</div>
  <div id="recaptcha-container"></div>
  <script>
    function post(obj) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(obj));
      }
    }

    function setStatus(txt) {
      var el = document.getElementById('status');
      if (el) el.textContent = txt;
    }

    var firebaseConfig = {
      apiKey: "AIzaSyC4ZPSAJcbb7xHzPdWlmqNo0yX2rnLeIgo",
      authDomain: "farmsking-510606.firebaseapp.com",
      projectId: "farmsking-510606",
      storageBucket: "farmsking-510606.firebasestorage.app",
      messagingSenderId: "742233980320",
      appId: "1:742233980320:web:baebebe2a59b7a4857b8c5"
    };

    var auth = null;
    try {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        if (!firebase.apps.length) {
          firebase.initializeApp(firebaseConfig);
        }
        auth = firebase.auth();
        post({ type: 'READY' });
      } else {
        setStatus('Security module failed to load.');
        post({ type: 'INIT_ERROR', message: 'Firebase JS failed to load. Please check internet connection.' });
      }
    } catch (initErr) {
      setStatus('Security initialization failed.');
      post({ type: 'INIT_ERROR', message: initErr && initErr.message ? initErr.message : 'Firebase init error.' });
    }

    window.__confirmationResult = null;
    window.__verifier = null;

    window.__sendOtp = function(fullPhone) {
      try {
        if (!auth) {
          post({ type: 'ERROR', code: 'auth/network-request-failed', message: 'SMS verification service not ready. Check internet.' });
          return;
        }
        setStatus('Verifying & sending SMS to ' + fullPhone + '...');
        if (window.__verifier) {
          try { window.__verifier.clear(); } catch (e) {}
          window.__verifier = null;
        }
        var container = document.getElementById('recaptcha-container');
        container.innerHTML = '';
        window.__verifier = new firebase.auth.RecaptchaVerifier('recaptcha-container', {
          size: 'invisible',
          callback: function() {
            setStatus('Security verified. Sending SMS...');
          },
          'expired-callback': function() {
            post({ type: 'ERROR', code: 'auth/captcha-check-failed', message: 'Verification expired. Please try again.' });
          }
        });
        auth.signInWithPhoneNumber(fullPhone, window.__verifier)
          .then(function(confirmationResult) {
            window.__confirmationResult = confirmationResult;
            setStatus('OTP sent!');
            post({ type: 'OTP_SENT' });
          })
          .catch(function(err) {
            setStatus('Could not send OTP.');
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
      } else if (msg.type === 'INIT_ERROR') {
        readyRef.current = false;
        if (sendResolverRef.current) {
          setVisible(false);
          const r = sendResolverRef.current;
          sendResolverRef.current = null;
          r.reject({ code: 'auth/network-request-failed', message: msg.message || 'Security check failed.' });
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

  // Keep WebView permanently mounted so Firebase JS stays preloaded and
  // window.__confirmationResult is NOT destroyed when the overlay closes.
  return (
    <View
      pointerEvents={visible ? 'auto' : 'none'}
      style={visible ? styles.overlay : styles.hiddenContainer}
    >
      <View style={visible ? styles.card : styles.hiddenCard}>
        {visible && (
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
        )}
        <View style={visible ? styles.webWrap : styles.hiddenWebWrap}>
          {visible && <ActivityIndicator size="small" color="#16a34a" style={styles.loader} />}
          <WebView
            ref={webViewRef}
            originWhitelist={['*']}
            source={{ html: FIREBASE_HTML, baseUrl: 'https://farmsking.in' }}
            javaScriptEnabled
            domStorageEnabled
            thirdPartyCookiesEnabled
            sharedCookiesEnabled
            mixedContentMode="always"
            setSupportMultipleWindows={false}
            onMessage={handleMessage}
            style={styles.webview}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hiddenContainer: {
    position: 'absolute',
    left: -9999,
    top: -9999,
    width: 2,
    height: 2,
    opacity: 0,
  },
  hiddenCard: {
    width: 2,
    height: 2,
  },
  hiddenWebWrap: {
    width: 2,
    height: 2,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 99999,
    elevation: 99999,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 380,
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
    height: 440,
    backgroundColor: '#ffffff',
    position: 'relative',
  },
  loader: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 1,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
