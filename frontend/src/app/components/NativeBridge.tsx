'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

import { closeTopSheet } from './ui';

// Phone-only behaviour for the iOS/Android apps. Does nothing on the web.
export function NativeBridge() {
  const router = useRouter();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    // Android hardware back button: go back a page, or leave the app on the
    // home screen.
    const backListener = App.addListener('backButton', ({ canGoBack }) => {
      if (closeTopSheet()) return;

      if (canGoBack) {
        window.history.back();
      } else {
        App.exitApp();
      }
    });

    // Invite links (https://<site>/join?code=...) opened on the phone open the
    // matching page inside the app.
    const openListener = App.addListener('appUrlOpen', ({ url }) => {
      try {
        const { pathname, search } = new URL(url);
        router.push(`${pathname}${search}`);
      } catch {
        // Ignore links we cannot parse.
      }
    });

    return () => {
      backListener.then((listener) => listener.remove());
      openListener.then((listener) => listener.remove());
    };
  }, [router]);

  return null;
}
