import { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

const FIELD_CLASSES =
  "w-full bg-surface-container-low border border-outline-variant rounded text-body-md text-on-surface placeholder:text-outline px-md py-sm focus:outline-none focus:border-primary transition-colors disabled:opacity-50";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export function Input({ label, id, className = "", ...props }: InputProps) {
  const inputId = id ?? props.name;
  return (
    <label htmlFor={inputId} className="flex flex-col gap-xs text-label-md text-on-surface-variant">
      {label}
      <input id={inputId} className={`${FIELD_CLASSES} ${className}`} {...props} />
    </label>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
}

export function Textarea({ label, id, className = "", ...props }: TextareaProps) {
  const textareaId = id ?? props.name;
  return (
    <label htmlFor={textareaId} className="flex flex-col gap-xs text-label-md text-on-surface-variant">
      {label}
      <textarea id={textareaId} className={`${FIELD_CLASSES} resize-none ${className}`} {...props} />
    </label>
  );
}
