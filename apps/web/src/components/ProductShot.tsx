// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import "@vaportown/phonemock/frame.css";

export type PhoneShotName = "tasks" | "pool";

/** A Vapor for iOS simulator capture inside the Phonemock phone frame. */
export function PhoneShot({
  name,
  alt,
  eager = false,
}: {
  readonly name: PhoneShotName;
  readonly alt: string;
  readonly eager?: boolean;
}) {
  return (
    <div className="ps-phone phonemock-frame">
      <div className="phonemock-frame-body">
        <img
          className="ps-phone-img"
          src={`/product/ios-${name}.webp`}
          srcSet={`/product/ios-${name}.webp 520w, /product/ios-${name}-native.webp 1179w`}
          sizes="(max-width: 720px) 224px, 248px"
          alt={alt}
          width={260}
          height={564}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
        />
      </div>
    </div>
  );
}
