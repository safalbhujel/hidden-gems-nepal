import { OperationForm } from './OperationForm'
import { getView, type Section } from '@/lib/operations/catalog'
import type { AdminOptions, AdminRecord } from '@/lib/operations/records'
import { parsePostgisPoint } from '@/lib/utils/geo'

export function RecordEditor({ section, row, options, initial }: {
  section: Section; row?: AdminRecord; options: AdminOptions; initial?: Record<string, string>
}) {
  const coords = parsePostgisPoint(row?.location)
  return (
    <OperationForm section={section} operation={row ? 'update' : 'create'} id={row?.id} label={row ? 'Save changes' : 'Create record'}>
      <div className="ops-fields">
        {getView(section).fields?.map((field) => {
          const value = field.name === 'latitude' ? coords?.lat : field.name === 'longitude' ? coords?.lng : row?.[field.name] ?? initial?.[field.name]
          const text = value == null ? '' : String(value)
          const choices = options[field.name]
          if (field.type === 'checkbox') return <label key={field.name} className="ops-check"><input name={field.name} type="checkbox" defaultChecked={row ? value === true : true} /> {field.label}</label>
          return (
            <label key={field.name} className={field.type === 'area' ? 'ops-wide' : undefined}>
              {field.label}
              {field.type === 'area' ? <textarea name={field.name} defaultValue={text} required={field.required} maxLength={6000} rows={4} /> :
                choices ? <select name={field.name} required={field.required} defaultValue={text}>
                  <option value="">Select {field.label.toLowerCase()}</option>
                  {text && !choices.some(({ id }) => id === text) && <option value={text}>{text}</option>}
                  {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select> :
                <input name={field.name} type={field.type ?? 'text'} step={field.type === 'number' ? 'any' : undefined} defaultValue={text} maxLength={2048} required={field.required} />}
            </label>
          )
        })}
      </div>
    </OperationForm>
  )
}
