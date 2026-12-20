import type { SVGProps } from 'react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  size?: number;
};

function IconBase({ size = 20, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="icon"
      {...props}
    />
  );
}

export function ShrimpIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4.5 14.5c.8-4.8 4.6-8 9.1-7.2 3 .5 5.3 2.8 5.3 5.5 0 2.9-2.8 5.1-6.4 5.1H8.2" />
      <path d="M13.8 7.3c1-1.7 2.8-2.7 4.7-2.7" />
      <path d="M18.8 8.1c1 .6 1.8 1.7 1.7 3" />
      <path d="M8.5 17.9c1 1.2 2.1 1.8 3.4 1.9" />
      <circle cx="7.5" cy="13.5" r="1" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function NetIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13.1 13.1 20 20" />
      <path d="M6.1 6.1 11.9 11.9M11.9 6.1 6.1 11.9" />
    </IconBase>
  );
}

export function FeedIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="7" cy="7" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="12" cy="5.5" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="16.5" cy="8" r="1.25" fill="currentColor" stroke="none" />
      <path d="M4 12.5h16l-1.8 5.2a2 2 0 0 1-1.9 1.3H7.7a2 2 0 0 1-1.9-1.3L4 12.5Z" />
      <path d="M8 15.8h8" />
    </IconBase>
  );
}

export function TestIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M9 3h6" />
      <path d="M10 3v6.2L5.8 17a2.5 2.5 0 0 0 2.2 3.5h8a2.5 2.5 0 0 0 2.2-3.5L14 9.2V3" />
      <path d="M7.4 14.5h9.2" />
      <path d="M9.5 17.5h5" />
    </IconBase>
  );
}

export function WaterIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 3.2c-2.8 3.5-5.8 6.8-5.8 10.4a5.8 5.8 0 0 0 11.6 0c0-3.6-3-6.9-5.8-10.4Z" />
      <path d="M9.5 14.8c.3 1.5 1.2 2.3 2.5 2.5" />
    </IconBase>
  );
}

export function ToolsIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </IconBase>
  );
}

export function ScrapeIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="4" y="4" width="16" height="16" rx="2.5" />
      <path d="M4 10h16M10 4v16" />
      <path d="m14.2 14.2 1.3 1.3M16.5 12.5l1.3 1.3M12.5 16l1.3 1.3" />
    </IconBase>
  );
}

export function HardwareIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M14.5 6.5a4 4 0 0 0-5.2 4.9L4 16.7V20h3.3l5.3-5.3a4 4 0 0 0 4.9-5.2l-2.5 2.5-2.5-.6-.6-2.5 2.6-2.4Z" />
    </IconBase>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </IconBase>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m6 6 12 12M18 6 6 18" />
    </IconBase>
  );
}

export function TankIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="4" y="5" width="16" height="13" rx="2" />
      <path d="M4 14.5c2.2 1 3.8 1 6 0s3.8-1 6 0 2.8 1 4 0" />
      <path d="M8 21h8" />
      <path d="M12 18v3" />
    </IconBase>
  );
}

export function BookIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v15.5H7A2.5 2.5 0 0 0 4.5 21V5.5Z" />
      <path d="M4.5 18.5A2.5 2.5 0 0 1 7 16h12.5" />
      <path d="M8.5 7.5h7M8.5 11h5" />
    </IconBase>
  );
}

export function ChecklistIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="m3.5 6 1.4 1.4L7 4.8" />
      <path d="m3.5 12 1.4 1.4L7 10.8" />
      <circle cx="5.2" cy="18" r="1.4" />
    </IconBase>
  );
}
