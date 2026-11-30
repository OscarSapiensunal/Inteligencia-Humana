import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { initials } from '@/ui/lib/format';
import s from './controls.module.css';

type Tone = 'default' | 'primary' | 'ghost' | 'danger';
interface ButtonLook { tone?: Tone; size?: 'md' | 'small'; block?: boolean }

const buttonClass = ({ tone = 'default', size = 'md', block }: ButtonLook, extra?: string) =>
  [s.button, tone !== 'default' && s[tone], size === 'small' && s.small, block && s.block, extra].filter(Boolean).join(' ');

export function Button({ tone, size, block, className, type = 'button', ...rest }: ButtonLook & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={buttonClass({ tone, size, block }, className)} {...rest} />;
}

export function ButtonLink({ tone, size, block, className, ...rest }: ButtonLook & LinkProps) {
  return <Link className={buttonClass({ tone, size, block }, className)} {...rest} />;
}

interface FieldShell { label: string; hint?: string; error?: string }

function Shell({ id, label, hint, error, children }: FieldShell & { id: string; children: ReactNode }) {
  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={id}>{label}</label>
      {children}
      {hint && !error ? <p id={`${id}-hint`} className={s.hint}>{hint}</p> : null}
      {error ? <p id={`${id}-error`} className={s.error} role="alert">{error}</p> : null}
    </div>
  );
}

const describedBy = (id: string, hint?: string, error?: string) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined;

export function TextField({ label, hint, error, ...rest }: FieldShell & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Shell id={id} label={label} hint={hint} error={error}>
      <input id={id} className={s.input} aria-invalid={!!error} aria-describedby={describedBy(id, hint, error)} {...rest} />
    </Shell>
  );
}

export function TextArea({ label, hint, error, ...rest }: FieldShell & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Shell id={id} label={label} hint={hint} error={error}>
      <textarea id={id} className={s.input} aria-invalid={!!error} aria-describedby={describedBy(id, hint, error)} {...rest} />
    </Shell>
  );
}

export function SelectField({ label, hint, error, children, ...rest }: FieldShell & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Shell id={id} label={label} hint={hint} error={error}>
      <select id={id} className={s.input} aria-invalid={!!error} aria-describedby={describedBy(id, hint, error)} {...rest}>
        {children}
      </select>
    </Shell>
  );
}

export interface SegmentOption<T extends string> { value: T; label: string; disabled?: boolean }

export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: SegmentOption<T>[]; value: T; onChange(v: T): void;
}) {
  return (
    <div className={s.segmented} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} disabled={o.disabled}
          onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error' | 'success'; children: ReactNode }) {
  return <div className={s.notice} data-tone={tone} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function Avatar({ name }: { name: string }) {
  return <span className={s.avatar} aria-hidden="true">{initials(name)}</span>;
}
