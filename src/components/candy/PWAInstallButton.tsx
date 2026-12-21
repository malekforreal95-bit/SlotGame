import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from './usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'icon' | 'row';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'row' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const canShow = isInstallable || isIOS;
  if (!canShow) return null;

  const handlePress = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'icon' ? (
        <button
          type="button"
          onClick={handlePress}
          className="luxury-round-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#a61c62] cursor-pointer"
          aria-label="Install Velora Slots X1000 app"
        >
          <Download className="h-[17px] w-[17px]" strokeWidth={2.5} />
        </button>
      ) : (
        <button
          type="button"
          onClick={handlePress}
          className="mt-2.5 flex w-full items-center justify-between rounded-2xl border-2 border-[#ffc8e2] bg-gradient-to-b from-[#fffdf9] to-[#ffedf6] px-3.5 py-2.5 text-left shadow-sm transition active:scale-[0.98] cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <img
              src="/velora-icon.png"
              alt="Velora app icon"
              className="h-9 w-9 rounded-xl border border-[#ffd875] shadow-sm object-cover shrink-0"
            />
            <span className="leading-tight">
              <span className="block text-[12px] font-black tracking-wide text-[#9e145c]">
                {isInstallable ? 'INSTALL APP' : 'ADD TO HOME SCREEN'}
              </span>
              <span className="block text-[10px] font-bold text-[#7d4065]">
                Launch VELORA SLOTS X1000 fullscreen
              </span>
            </span>
          </span>
          {isInstallable ? (
            <Download className="h-4.5 w-4.5 text-[#d41e76] shrink-0" strokeWidth={2.6} />
          ) : (
            <Smartphone className="h-4.5 w-4.5 text-[#d41e76] shrink-0" strokeWidth={2.4} />
          )}
        </button>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#42102c]/45 p-4 backdrop-blur-[2px]">
          <div className="candy-modal-panel relative w-full max-w-[320px] rounded-3xl p-5 text-center">
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="luxury-round-btn absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
              aria-label="Close install instructions"
            >
              <X className="h-4 w-4" strokeWidth={2.8} />
            </button>
            <img
              src="/velora-icon.png"
              alt="Velora Slots X1000 icon"
              className="mx-auto h-16 w-16 rounded-2xl border-2 border-[#ffd875] shadow-md object-cover"
            />
            <h3 className="candy-font mt-3 text-[18px] font-bold text-[#8a1252]">
              Install VELORA X1000
            </h3>
            <p className="mt-2 text-[12.5px] font-semibold leading-relaxed text-[#5c2548]">
              1. Tap the <strong>Share</strong> button in Safari.
              <br />
              2. Scroll down and select <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="bonus-continue-btn candy-font mt-4 w-full rounded-2xl py-2.5 text-[14px] font-bold tracking-wide text-white cursor-pointer"
            >
              GOT IT
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#ffd470] bg-[#4f1339]/92 px-3.5 py-1 text-[11px] font-bold text-[#fff8e0] shadow-lg whitespace-nowrap"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#ffd86b]" strokeWidth={2.5} />
      <span>Offline mode — cached game ready</span>
    </div>
  );
};
