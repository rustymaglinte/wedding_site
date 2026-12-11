import type { ComponentProps } from 'react';
import { Select } from '../../components/ui/form';

const COMMON = [
  'Asia/Manila',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'Europe/Rome',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
];

function allTimeZones(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return COMMON;
  }
}

/** Common wedding timezones first, then every IANA zone. */
export function TimezoneSelect(props: ComponentProps<'select'>) {
  const rest = allTimeZones().filter((tz) => !COMMON.includes(tz));
  return (
    <Select {...props}>
      <optgroup label="Common">
        {COMMON.map((tz) => (
          <option key={tz} value={tz}>
            {tz.replace(/_/g, ' ')}
          </option>
        ))}
      </optgroup>
      <optgroup label="All timezones">
        {rest.map((tz) => (
          <option key={tz} value={tz}>
            {tz.replace(/_/g, ' ')}
          </option>
        ))}
      </optgroup>
    </Select>
  );
}
