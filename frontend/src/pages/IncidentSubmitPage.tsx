import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link } from 'react-router-dom'
import {
  MapPin, Upload, Mic, AlertTriangle, CheckCircle2,
  ArrowLeft, Info, User, Eye, EyeOff
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { INCIDENT_CATEGORY_LABELS } from '@/lib/utils'
import { useAppStore } from '@/stores/appStore'
import { SimulationBanner } from '@/components/ui/SimulationBanner'

// -----------------------------------------------------------------------------
// Validation schema
// -----------------------------------------------------------------------------
const incidentSchema = z.object({
  category: z.enum([
    'flooding', 'waterlogging', 'road_blockage', 'fallen_tree',
    'medical_emergency', 'extreme_heat', 'infrastructure_damage', 'other'
  ], { required_error: 'Please select a category' }),
  description: z.string()
    .min(20, 'Please describe the incident in at least 20 characters')
    .max(1000, 'Description must be under 1000 characters'),
  landmark: z.string().max(200).optional(),
  affectedPeopleCount: z.number().int().min(0).max(10000).optional(),
  contactName: z.string().max(100).optional(),
  contactPhone: z.string()
    .regex(/^(\+91)?[6-9]\d{9}$/, 'Please enter a valid Indian mobile number')
    .optional()
    .or(z.literal('')),
  locationConsent: z.boolean(),
  dataConsent: z.boolean().refine(val => val === true, 'You must consent to data use to submit a report'),
  isAnonymous: z.boolean(),
})

type IncidentFormData = z.infer<typeof incidentSchema>

const CATEGORIES = Object.entries(INCIDENT_CATEGORY_LABELS)

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------
export function IncidentSubmitPage() {
  const { simulation } = useAppStore()
  const [submitted, setSubmitted] = useState(false)
  const [referenceCode, setReferenceCode] = useState<string | null>(null)
  const [locationDetecting, setLocationDetecting] = useState(false)
  const [detectedLocation, setDetectedLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [showContact, setShowContact] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<IncidentFormData>({
    resolver: zodResolver(incidentSchema),
    defaultValues: {
      locationConsent: false,
      dataConsent: false,
      isAnonymous: true,
    },
  })

  const locationConsent = watch('locationConsent')
  const isAnonymous = watch('isAnonymous')
  const category = watch('category')

  async function onSubmit(data: IncidentFormData) {
    // Placeholder — real submission will POST to /api/v1/incidents
    await new Promise(resolve => setTimeout(resolve, 1200))

    // Generate a placeholder reference (backend generates the real secure code)
    const ref = 'CG-' + Math.random().toString(36).substring(2, 6).toUpperCase()
    setReferenceCode(ref)
    setSubmitted(true)
  }

  function handleDetectLocation() {
    if (!locationConsent) {
      setLocationError('Please consent to location access above first.')
      return
    }
    setLocationDetecting(true)
    setLocationError(null)

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDetectedLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setLocationDetecting(false)
      },
      (err) => {
        setLocationError(`Location unavailable: ${err.message}. You can enter a landmark instead.`)
        setLocationDetecting(false)
      },
      { timeout: 10000, maximumAge: 60000 }
    )
  }

  if (submitted && referenceCode) {
    return (
      <SuccessScreen
        referenceCode={referenceCode}
        isSimulation={simulation.isActive}
      />
    )
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)]">
      {simulation.isActive && <SimulationBanner />}

      <div className={cn('max-w-xl mx-auto px-4 py-6', simulation.isActive && 'pt-14')}>
        {/* Back link */}
        <Link
          to="/portal"
          className="flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-cyan-400 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Citizen Portal
        </Link>

        <h1 className="text-xl font-bold text-[var(--text-primary)] mb-1">Submit Incident Report</h1>
        <p className="text-sm text-[var(--text-secondary)] mb-6">
          No account required. You will receive a reference code to track your report.
        </p>

        {simulation.isActive && (
          <div className="mb-4 p-3 rounded-lg bg-amber-400/10 border border-amber-400/30 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5" />
            <p className="text-xs text-amber-400">
              <strong>Simulation Active</strong> — This report will be recorded as a simulation
              incident. It will not enter the live incident queue or dispatch real responders.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {/* Category */}
          <div>
            <label className="block text-sm font-semibold text-[var(--text-primary)] mb-2">
              Incident Type <span className="text-danger-400">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map(([value, label]) => (
                <label
                  key={value}
                  className={cn(
                    'flex items-center gap-2.5 p-3 rounded-lg border cursor-pointer transition-all text-sm',
                    category === value
                      ? 'border-cyan-400/50 bg-cyan-400/5 text-[var(--text-primary)]'
                      : 'border-navy-600/40 bg-navy-800/40 text-[var(--text-secondary)] hover:border-navy-500'
                  )}
                >
                  <input
                    type="radio"
                    value={value}
                    {...register('category')}
                    className="sr-only"
                  />
                  <span className={cn(
                    'w-3 h-3 rounded-full border-2 flex-shrink-0',
                    category === value ? 'border-cyan-400 bg-cyan-400' : 'border-navy-500'
                  )} />
                  {label}
                </label>
              ))}
            </div>
            {errors.category && (
              <p className="text-xs text-danger-400 mt-1">{errors.category.message}</p>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-semibold text-[var(--text-primary)] mb-2">
              Description <span className="text-danger-400">*</span>
            </label>
            <textarea
              {...register('description')}
              rows={4}
              placeholder="Describe what you are observing. Include any relevant details about severity, affected areas, or immediate dangers."
              className="input-field resize-none"
            />
            {errors.description && (
              <p className="text-xs text-danger-400 mt-1">{errors.description.message}</p>
            )}
          </div>

          {/* Location */}
          <div>
            <label className="block text-sm font-semibold text-[var(--text-primary)] mb-2">
              Location
            </label>
            <div className="p-3 rounded-lg bg-navy-800/40 border border-navy-600/30 mb-3">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('locationConsent')}
                  className="mt-0.5 rounded border-navy-600"
                />
                <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  I consent to sharing my device location to help responders locate this incident.
                  Location data is used only for this incident and not stored beyond resolution.
                </span>
              </label>
            </div>
            <div className="flex gap-2 mb-3">
              <button
                type="button"
                onClick={handleDetectLocation}
                disabled={locationDetecting}
                className={cn(
                  'btn-secondary text-xs flex-1',
                  !locationConsent && 'opacity-50 cursor-not-allowed'
                )}
              >
                <MapPin className="w-3.5 h-3.5" />
                {locationDetecting ? 'Detecting…' : detectedLocation ? 'Location Detected' : 'Detect Location'}
              </button>
            </div>
            {detectedLocation && (
              <p className="text-xs text-emerald-400 mb-2 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Location: {detectedLocation.lat.toFixed(4)}, {detectedLocation.lng.toFixed(4)}
              </p>
            )}
            {locationError && (
              <p className="text-xs text-amber-400 mb-2 flex items-start gap-1">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5" />
                {locationError}
              </p>
            )}
            <input
              {...register('landmark')}
              type="text"
              placeholder="Or describe a nearby landmark (e.g. Near Kurla Station, Nehru Road)"
              className="input-field"
            />
          </div>

          {/* Affected people */}
          <div>
            <label className="block text-sm font-semibold text-[var(--text-primary)] mb-2">
              Approximate number of people affected (optional)
            </label>
            <input
              type="number"
              min={0}
              {...register('affectedPeopleCount', { valueAsNumber: true })}
              placeholder="e.g. 10"
              className="input-field"
            />
          </div>

          {/* Contact information — optional, anonymous by default */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-semibold text-[var(--text-primary)]">
                Contact Information
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('isAnonymous')}
                  className="rounded border-navy-600"
                />
                <span className="text-xs text-[var(--text-secondary)] flex items-center gap-1">
                  {isAnonymous ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  Stay anonymous
                </span>
              </label>
            </div>
            {!isAnonymous && (
              <div className="space-y-2">
                <input
                  {...register('contactName')}
                  type="text"
                  placeholder="Your name (optional)"
                  className="input-field"
                />
                <input
                  {...register('contactPhone')}
                  type="tel"
                  placeholder="Mobile number (optional, e.g. 9876543210)"
                  className="input-field"
                />
                {errors.contactPhone && (
                  <p className="text-xs text-danger-400">{errors.contactPhone.message}</p>
                )}
                <div className="p-2.5 rounded-lg bg-navy-900/50 border border-navy-600/20">
                  <p className="text-xs text-[var(--text-muted)] flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-cyan-400" />
                    Contact information is optional and used only to follow up on your report.
                    It is not shared publicly.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Media upload placeholder */}
          <div>
            <label className="block text-sm font-semibold text-[var(--text-primary)] mb-2">
              Add Photo (optional)
            </label>
            <div className="border-2 border-dashed border-navy-600/50 rounded-lg p-6 text-center hover:border-cyan-400/30 transition-colors">
              <Upload className="w-6 h-6 text-[var(--text-muted)] mx-auto mb-2" />
              <p className="text-xs text-[var(--text-secondary)]">Photo upload coming soon</p>
              <p className="text-2xs text-[var(--text-muted)] mt-1">
                Photos help responders assess the situation
              </p>
            </div>
          </div>

          {/* Data consent */}
          <div className="p-3 rounded-lg bg-navy-800/40 border border-navy-600/30">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                {...register('dataConsent')}
                className="mt-0.5 rounded border-navy-600"
              />
              <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                <strong className="text-[var(--text-primary)]">I consent</strong> to this report being
                used by CLIMAGUARD for incident response coordination. I understand this information
                may be shared with authorised responders and authorities to address the incident.
              </span>
            </label>
            {errors.dataConsent && (
              <p className="text-xs text-danger-400 mt-1">{errors.dataConsent.message}</p>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary w-full justify-center"
          >
            {isSubmitting ? 'Submitting…' : 'Submit Report'}
          </button>

          <p className="text-xs text-[var(--text-muted)] text-center">
            For life-threatening emergencies, call <strong>112</strong> immediately.
            Do not wait for a platform response.
          </p>
        </form>
      </div>
    </div>
  )
}

function SuccessScreen({
  referenceCode,
  isSimulation,
}: {
  referenceCode: string
  isSimulation: boolean
}) {
  return (
    <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center px-4">
      <div className="max-w-sm w-full text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-400/10 border border-emerald-400/30 flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-8 h-8 text-emerald-400" />
        </div>
        <h1 className="text-xl font-bold text-[var(--text-primary)] mb-2">Report Submitted</h1>
        {isSimulation && (
          <p className="text-xs text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded-full px-3 py-1 inline-block mb-4">
            Simulation — not a live incident
          </p>
        )}
        <p className="text-sm text-[var(--text-secondary)] mb-6">
          Your incident has been received and will be reviewed shortly.
        </p>
        <div className="card-dark p-4 mb-6">
          <p className="text-xs text-[var(--text-muted)] mb-1">Your reference code</p>
          <p className="text-2xl font-mono font-bold text-cyan-400 tracking-widest">{referenceCode}</p>
          <p className="text-xs text-[var(--text-muted)] mt-2">
            Save this code to track your report status.
          </p>
        </div>
        <div className="flex gap-3 justify-center">
          <Link to="/portal" className="btn-secondary text-sm">
            Return to Portal
          </Link>
          <Link to="/incidents/submit" className="btn-ghost text-sm">
            Submit Another
          </Link>
        </div>
        <p className="text-xs text-[var(--text-muted)] mt-6">
          Emergency? Call <strong className="text-danger-400">112</strong>
        </p>
      </div>
    </div>
  )
}
