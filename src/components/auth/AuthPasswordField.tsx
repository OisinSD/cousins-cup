import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { AuthTextField } from './AuthTextField'

interface AuthPasswordFieldProps {
  id: string
  label: string
  autoComplete: 'current-password' | 'new-password'
  disabled?: boolean
  required?: boolean
  minLength?: number
}

export function AuthPasswordField({
  id,
  label,
  autoComplete,
  disabled = false,
  required = true,
  minLength,
}: AuthPasswordFieldProps) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <AuthTextField
        autoComplete={autoComplete}
        disabled={disabled}
        id={id}
        label={label}
        minLength={minLength}
        required={required}
        type={visible ? 'text' : 'password'}
      />
      <button
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute right-2 top-[31px] grid size-9 place-items-center rounded-lg text-muted outline-none transition hover:text-white focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
        disabled={disabled}
        onClick={() => setVisible((current) => !current)}
        type="button"
      >
        {visible ? (
          <EyeOff aria-hidden="true" size={16} />
        ) : (
          <Eye aria-hidden="true" size={16} />
        )}
      </button>
    </div>
  )
}
