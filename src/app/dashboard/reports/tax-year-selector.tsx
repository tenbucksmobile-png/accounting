'use client';
import { useRouter, usePathname } from 'next/navigation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function TaxYearSelector({ currentYear, years: yearList }: { currentYear: number; years?: number[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const years = yearList && yearList.length ? yearList : [currentYear];

  return (
    <Select
      value={String(currentYear)}
      onValueChange={(v: string | null) => router.push(`${pathname}?year=${v ?? currentYear}`)}
    >
      <SelectTrigger className="w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {years.map(y => (
          <SelectItem key={y} value={String(y)}>
            {y - 1}/{String(y).slice(2)} tax year
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
