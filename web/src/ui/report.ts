const NEW_ISSUE = "https://github.com/hawk-2/talonLMS-prod/issues/new";

/** Facts about the device only. The issue is public, so nothing about the student goes in. */
export interface DeviceFacts {
  userAgent: string;
  screen: string;
  window: string;
  installed: boolean;
}

export function bugReportUrl(device: DeviceFacts): string {
  const body = `**This page is public. Leave names, grades and other personal details out of your text and screenshots.**

## What happened


## What you expected


## Steps
1. 

## Device
- Browser: ${device.userAgent}
- Screen: ${device.screen}
- Window: ${device.window}
- Installed app: ${device.installed ? "yes" : "no"}
`;
  // No `labels` parameter: GitHub 404s it for people without write access. The template labels it.
  return `${NEW_ISSUE}?${new URLSearchParams({ template: "bug_report.md", body })}`;
}
