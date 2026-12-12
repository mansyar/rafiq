import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import adhanSrc from '@/assets/audio/adhan.mp3';
import { AttributionSection } from '@/components/attribution-section';
import { DataBackupSection } from '@/components/backup/data-backup-section';
import { ContentPacksSection } from '@/components/content-packs-section';
import { LocationPicker } from '@/components/location-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { getLaunchAtLogin, setLaunchAtLogin } from '@/lib/autostart';
import { DEFAULT_LOCALE, isSupportedLocale, type Locale, SUPPORTED_LOCALES } from '@/lib/locale';
import { useRecitationPlayer } from '@/lib/player-store';
import {
  CALCULATION_METHODS,
  type CalculationMethod,
  clampReminderLeadMinutes,
  getAdhanEnabled,
  getCalculationMethod,
  getNotificationEnabled,
  getReminderLeadMinutes,
  RESOLVED_LOCATION_QUERY_KEY,
  resolvedLocationQueryOptions,
  setAdhanEnabled,
  setCalculationMethod,
  setNotificationEnabled,
  setReminderLeadMinutes,
} from '@/lib/prayer';
import {
  DEFAULT_PRAYER_PREFERENCES,
  getPrayerPreferences,
  HIGH_LATITUDE_RULES,
  type HighLatitudeRule,
  isHighLatitudeRule,
  isValidIanaZone,
  PRAYER_KEYS,
  PRAYER_PREFERENCES_QUERY_KEY,
  type PrayerKey,
  type PrayerPreferences,
  type PrayerToggles,
  setPrayerPreferences,
  TIMEZONE_SUGGESTIONS,
  type TimezonePreference,
} from '@/lib/prayer-preferences';
import {
  deleteRecitationCache,
  formatCacheSize,
  getRecitationCacheSummary,
} from '@/lib/recitation-cache';
import { setSetting } from '@/lib/tauri';
import { useUpdateStore } from '@/lib/update-store';

export function Settings() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const currentLocale = isSupportedLocale(i18n.resolvedLanguage)
    ? i18n.resolvedLanguage
    : DEFAULT_LOCALE;

  async function selectLocale(locale: Locale) {
    await i18n.changeLanguage(locale);
    try {
      await setSetting('locale', locale);
    } catch {
      // Persistence unavailable (e.g. browser dev); in-app switch still applies.
    }
  }

  // ── Calculation method ────────────────────────────────────────────────
  const methodQuery = useQuery({
    queryKey: ['prayer-method'],
    queryFn: getCalculationMethod,
  });

  const methodMutation = useMutation({
    mutationFn: (m: CalculationMethod) => setCalculationMethod(m),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['prayer-method'] });
      await queryClient.invalidateQueries({ queryKey: ['prayer-times'] });
    },
  });

  // ── Toggles ───────────────────────────────────────────────────────────
  const notifQuery = useQuery({
    queryKey: ['notif-enabled'],
    queryFn: getNotificationEnabled,
  });
  const adhanQuery = useQuery({
    queryKey: ['adhan-enabled'],
    queryFn: getAdhanEnabled,
  });
  const reminderLeadQuery = useQuery({
    queryKey: ['reminder-lead'],
    queryFn: getReminderLeadMinutes,
  });

  const notifMutation = useMutation({
    mutationFn: (v: boolean) => setNotificationEnabled(v),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['notif-enabled'] }),
  });
  const adhanMutation = useMutation({
    mutationFn: (v: boolean) => setAdhanEnabled(v),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['adhan-enabled'] }),
  });
  // Persisting the lead also reschedules (see setReminderLeadMinutes), so a
  // change takes effect immediately without waiting for the next restart.
  const [reminderLeadDraft, setReminderLeadDraft] = useState<string | null>(null);
  const reminderLeadMutation = useMutation({
    mutationFn: (minutes: number) => setReminderLeadMinutes(minutes),
    onSuccess: async () => {
      setReminderLeadDraft(null);
      await queryClient.invalidateQueries({ queryKey: ['reminder-lead'] });
    },
    onError: async () => {
      // The lead may have persisted before the failure (e.g. a permission
      // rejection after the save); refetch so the pressed preset reflects
      // the stored value instead of going stale.
      await queryClient.invalidateQueries({ queryKey: ['reminder-lead'] });
    },
  });
  const reminderLead = reminderLeadQuery.data ?? 0;
  const reminderLeadPresets = [0, 5, 10, 15, 30];
  // A null draft means untouched: show a stored custom lead (e.g. 45) in the
  // input until the user edits it, mirroring the volume-draft pattern below.
  const reminderLeadInputValue =
    reminderLeadDraft ?? (reminderLeadPresets.includes(reminderLead) ? '' : String(reminderLead));
  const reminderLeadDraftText = reminderLeadDraft ?? '';
  const reminderLeadCustomInvalid =
    reminderLeadDraftText.trim() === '' || !Number.isFinite(Number(reminderLeadDraftText));

  function applyCustomReminderLead() {
    if (reminderLeadCustomInvalid) return;
    reminderLeadMutation.mutate(clampReminderLeadMinutes(Number(reminderLeadDraftText)));
  }

  // ── Launch at login ──────────────────────────────────────────────────
  const autostartQuery = useQuery({
    queryKey: ['launch-at-login'],
    queryFn: getLaunchAtLogin,
  });
  const autostartMutation = useMutation({
    mutationFn: (v: boolean) => setLaunchAtLogin(v),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['launch-at-login'] }),
  });

  // ── Prayer preferences (FR-8) ─────────────────────────────────────────
  const preferencesQuery = useQuery({
    queryKey: PRAYER_PREFERENCES_QUERY_KEY,
    queryFn: getPrayerPreferences,
  });
  const resolvedLocationQuery = useQuery(resolvedLocationQueryOptions());

  const [volumeDraft, setVolumeDraft] = useState<number | null>(null);
  const [timezoneDraft, setTimezoneDraft] = useState<string | null>(null);
  const [timezoneError, setTimezoneError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const preferences = preferencesQuery.data ?? DEFAULT_PRAYER_PREFERENCES;
  const savedFixedZone = preferences.timezone.mode === 'fixed' ? preferences.timezone.zone : '';
  const timezoneInputValue = timezoneDraft ?? savedFixedZone;
  const volumeValue = volumeDraft ?? preferences.volume;
  // While preferences are loading or failed to load, every card-local control
  // stays disabled: acting on the fallback would persist defaults over the
  // user's real stored preferences.
  const preferencesUnavailable =
    preferencesQuery.isLoading || preferencesQuery.isError || !preferencesQuery.data;

  async function invalidatePrayerData() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: PRAYER_PREFERENCES_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: RESOLVED_LOCATION_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: ['prayer-times'] }),
      queryClient.invalidateQueries({ queryKey: ['prayer-method'] }),
    ]);
  }

  function applyPreferences(data: PrayerPreferences) {
    queryClient.setQueryData(PRAYER_PREFERENCES_QUERY_KEY, data);
    void invalidatePrayerData();
  }

  // A running preview follows the slider without restarting or pausing.
  useEffect(() => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    audio.volume = Math.min(Math.max(volumeValue, 0), 100) / 100;
  }, [volumeValue]);

  // Navigating away unmounts the card, so the preview must stop.
  useEffect(() => {
    const audio = previewAudioRef.current;
    return () => audio?.pause();
  }, []);

  const prayersMutation = useMutation({
    mutationFn: (prayers: PrayerToggles) => setPrayerPreferences({ prayers }),
    onSuccess: applyPreferences,
  });
  const volumeMutation = useMutation({
    mutationFn: (volume: number) => setPrayerPreferences({ volume }),
    onSuccess: (data) => {
      setVolumeDraft(null);
      applyPreferences(data);
    },
  });
  const timezoneMutation = useMutation({
    mutationFn: (timezone: TimezonePreference) => setPrayerPreferences({ timezone }),
    onSuccess: (data) => {
      setTimezoneDraft(null);
      setTimezoneError(null);
      applyPreferences(data);
    },
  });
  const highLatitudeMutation = useMutation({
    mutationFn: (rule: HighLatitudeRule) => setPrayerPreferences({ high_latitude_rule: rule }),
    onSuccess: applyPreferences,
  });

  function togglePrayer(key: PrayerKey) {
    const current = preferencesQuery.data?.prayers;
    if (!current) return;
    const next: PrayerToggles = { ...current };
    next[key] = !current[key];
    prayersMutation.mutate(next);
  }

  function commitVolume() {
    if (preferencesQuery.data === undefined) return;
    if (volumeDraft === null || volumeMutation.isPending) return;
    if (volumeDraft === preferencesQuery.data.volume) {
      setVolumeDraft(null);
      return;
    }
    volumeMutation.mutate(volumeDraft);
  }

  async function startPreview() {
    const audio = previewAudioRef.current;
    if (!audio) return;
    audio.volume = Math.min(Math.max(volumeValue, 0), 100) / 100;
    audio.currentTime = 0;
    try {
      await audio.play();
      setPreviewing(true);
    } catch {
      setPreviewing(false);
    }
  }

  function togglePreview() {
    if (!previewing) {
      void startPreview();
      return;
    }
    previewAudioRef.current?.pause();
    setPreviewing(false);
  }

  function saveTimezone() {
    if (preferencesQuery.data === undefined) return;
    const zone = timezoneInputValue.trim();
    if (!isValidIanaZone(zone)) {
      setTimezoneError(t('settings.prayerPreferences.timezoneInvalid'));
      return;
    }
    setTimezoneError(null);
    timezoneMutation.mutate({ mode: 'fixed', zone });
  }

  // ── Updates ───────────────────────────────────────────────────────────
  const updateStatus = useUpdateStore((s) => s.status);
  const manualUpdateCheck = useUpdateStore((s) => s.manualCheck);

  // ── Recitation cache (FR-5) ───────────────────────────────────────────
  const [confirmClear, setConfirmClear] = useState(false);
  const cacheQuery = useQuery({
    queryKey: ['recitation-cache'],
    queryFn: getRecitationCacheSummary,
  });
  const cacheDelete = useMutation({
    mutationFn: (surahId: number | null) => deleteRecitationCache(surahId ?? undefined),
    onSuccess: async (_freed, surahId) => {
      // Stop playback gracefully when the file it is playing was just deleted.
      const player = useRecitationPlayer.getState();
      if (
        player.status !== 'idle' &&
        player.current &&
        (surahId === null || player.current.surahId === surahId)
      ) {
        player.stop();
      }
      setConfirmClear(false);
      await queryClient.invalidateQueries({ queryKey: ['recitation-cache'] });
    },
  });

  const updateStatusText =
    updateStatus.kind === 'available'
      ? t('settings.updateAvailable', { version: updateStatus.version })
      : updateStatus.kind === 'latest'
        ? t('settings.upToDate')
        : updateStatus.kind === 'checking'
          ? t('settings.checking')
          : updateStatus.kind === 'error'
            ? t('settings.updateError')
            : t('settings.updatesHint');

  return (
    <section aria-labelledby="page-settings" className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle id="page-settings" className="font-heading text-2xl">
            {t('page.settings.title')}
          </CardTitle>
          <p className="text-sm text-muted-foreground">{t('page.settings.subtitle')}</p>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Re-run onboarding */}
          <div className="space-y-1">
            <Button
              variant="outline"
              className="w-full border-emerald-600/40 hover:bg-emerald-600/5 dark:border-emerald-400/40 dark:hover:bg-emerald-400/5"
              onClick={() => navigate('/onboarding')}
            >
              {t('settings.runSetupAgain')}
            </Button>
            <p className="text-xs text-muted-foreground">{t('settings.runSetupAgainHint')}</p>
          </div>

          <Separator />

          {/* Language */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t('settings.language')}</legend>
            <div className="flex gap-2">
              {SUPPORTED_LOCALES.map((locale) => (
                <Button
                  key={locale}
                  variant={currentLocale === locale ? 'default' : 'outline'}
                  aria-pressed={currentLocale === locale}
                  onClick={() => selectLocale(locale)}
                >
                  {t(`settings.languages.${locale}`)}
                </Button>
              ))}
            </div>
          </fieldset>

          <Separator />

          {/* Method */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t('settings.method')}</legend>
            <div className="flex flex-wrap gap-2">
              {CALCULATION_METHODS.map((m) => {
                const active = methodQuery.data === m;
                return (
                  <Button
                    key={m}
                    variant={active ? 'default' : 'outline'}
                    size="sm"
                    aria-pressed={active}
                    disabled={methodQuery.isLoading || methodMutation.isPending}
                    onClick={() => methodMutation.mutate(m)}
                  >
                    {t(`settings.methods.${m}` as const)}
                  </Button>
                );
              })}
            </div>
            {methodMutation.isError && (
              <p className="text-xs text-destructive" role="alert">
                {String(methodMutation.error)}
              </p>
            )}
          </fieldset>

          <Separator />

          {/* Location */}
          <LocationPicker idPrefix="settings" />

          <Separator />

          {/* Toggles */}
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">{t('settings.launchAtLogin')}</p>
                  <p className="text-xs text-muted-foreground">{t('settings.launchAtLoginHint')}</p>
                </div>
                <Button
                  variant={autostartQuery.data ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={!!autostartQuery.data}
                  disabled={autostartQuery.isLoading || autostartMutation.isPending}
                  onClick={() => autostartMutation.mutate(!autostartQuery.data)}
                >
                  {autostartQuery.data ? t('settings.toggleOn') : t('settings.toggleOff')}
                </Button>
              </div>
              {autostartMutation.isError && (
                <p className="text-xs text-destructive" role="alert">
                  {t('settings.toggleError', { message: String(autostartMutation.error) })}
                </p>
              )}
            </div>
          </div>

          <Separator />

          {/* Updates */}
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium">{t('settings.updates')}</p>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {updateStatusText}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={updateStatus.kind === 'checking'}
              onClick={() => void manualUpdateCheck()}
            >
              {updateStatus.kind === 'checking'
                ? t('settings.checking')
                : t('settings.checkForUpdates')}
            </Button>
          </div>

          <Separator />

          {/* Recitation downloads (FR-5) */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t('settings.cacheTitle')}</legend>
            <p className="text-xs text-muted-foreground">{t('settings.cacheHint')}</p>
            {cacheQuery.isError && (
              <p className="text-xs text-destructive" role="alert">
                {String(cacheQuery.error)}
              </p>
            )}
            {cacheQuery.data && (
              <>
                {cacheQuery.data.surahs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('settings.cacheEmpty')}</p>
                ) : (
                  <div className="space-y-1" aria-live="polite">
                    <p className="text-sm font-medium tabular-nums">
                      {t('settings.cacheTotal', {
                        size: formatCacheSize(cacheQuery.data.total_bytes, currentLocale),
                      })}
                    </p>
                    {cacheQuery.data.surahs.map((s) => (
                      <div key={s.surah_id} className="flex items-center justify-between gap-2">
                        <span className="text-sm text-muted-foreground tabular-nums">
                          {t('settings.cacheSurahRow', {
                            surah: s.surah_id,
                            ayahs: s.ayah_count,
                            size: formatCacheSize(s.size_bytes, currentLocale),
                          })}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={t('settings.cacheDeleteSurah', { surah: s.surah_id })}
                          disabled={cacheDelete.isPending}
                          onClick={() => cacheDelete.mutate(s.surah_id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 pt-1">
                  {confirmClear ? (
                    <>
                      <span className="text-xs text-destructive" role="alert">
                        {t('settings.cacheConfirmClear')}
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={cacheDelete.isPending}
                          onClick={() => cacheDelete.mutate(null)}
                        >
                          {t('settings.cacheYes')}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={cacheDelete.isPending}
                          onClick={() => setConfirmClear(false)}
                        >
                          {t('settings.cancel')}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span />
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={
                          !cacheQuery.data ||
                          cacheQuery.data.total_bytes === 0 ||
                          cacheDelete.isPending
                        }
                        onClick={() => setConfirmClear(true)}
                      >
                        {t('settings.cacheClearAll')}
                      </Button>
                    </>
                  )}
                </div>
              </>
            )}
          </fieldset>
          <Separator />
          <AttributionSection />
          <DataBackupSection />
          <Separator />
          <ContentPacksSection />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-xl">
            {t('settings.prayerPreferences.title')}
          </CardTitle>
          <p className="text-sm text-muted-foreground">{t('settings.prayerPreferences.hint')}</p>
        </CardHeader>
        <CardContent className="space-y-6">
          {preferencesQuery.isError && (
            <p className="text-xs text-destructive" role="alert">
              {t('settings.prayerPreferences.loadError', {
                message: String(preferencesQuery.error),
              })}
            </p>
          )}
          {/* Master notification and adhan switches */}
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p id="settings-notifications-label" className="text-sm font-medium">
                    {t('settings.notifications')}
                  </p>
                  <p className="text-xs text-muted-foreground">{t('settings.notificationsHint')}</p>
                </div>
                <Button
                  variant={notifQuery.data ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={!!notifQuery.data}
                  aria-labelledby="settings-notifications-label"
                  disabled={notifQuery.isLoading || notifMutation.isPending}
                  onClick={() => notifMutation.mutate(!notifQuery.data)}
                >
                  {notifQuery.data ? t('settings.toggleOn') : t('settings.toggleOff')}
                </Button>
              </div>
              {notifMutation.isError && (
                <p className="text-xs text-destructive" role="alert">
                  {t('settings.toggleError', { message: String(notifMutation.error) })}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p id="settings-adhan-label" className="text-sm font-medium">
                    {t('settings.adhan')}
                  </p>
                  <p className="text-xs text-muted-foreground">{t('settings.adhanHint')}</p>
                </div>
                <Button
                  variant={adhanQuery.data ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={!!adhanQuery.data}
                  aria-labelledby="settings-adhan-label"
                  disabled={adhanQuery.isLoading || adhanMutation.isPending}
                  onClick={() => adhanMutation.mutate(!adhanQuery.data)}
                >
                  {adhanQuery.data ? t('settings.toggleOn') : t('settings.toggleOff')}
                </Button>
              </div>
              {adhanMutation.isError && (
                <p className="text-xs text-destructive" role="alert">
                  {t('settings.toggleError', { message: String(adhanMutation.error) })}
                </p>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {t('settings.prayerPreferences.masterHint')}
            </p>
          </div>

          {/* Pre-prayer reminder lead */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              {t('settings.prayerPreferences.reminderLeadTitle')}
            </legend>
            <p className="text-xs text-muted-foreground">
              {t('settings.prayerPreferences.reminderLeadHint')}
            </p>
            {reminderLeadQuery.isError && (
              <p className="text-xs text-destructive" role="alert">
                {t('settings.prayerPreferences.reminderLeadLoadError')}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {reminderLeadPresets.map((preset) => (
                <Button
                  key={preset}
                  variant={reminderLead === preset ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={reminderLead === preset}
                  disabled={reminderLeadQuery.isLoading || reminderLeadMutation.isPending}
                  onClick={() => reminderLeadMutation.mutate(preset)}
                >
                  {preset === 0
                    ? t('settings.prayerPreferences.reminderLeadOff')
                    : t('settings.prayerPreferences.reminderLeadMinutes', { value: preset })}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="settings-reminder-lead-custom" className="text-sm">
                {t('settings.prayerPreferences.reminderLeadCustom')}
              </label>
              <input
                id="settings-reminder-lead-custom"
                aria-label={t('settings.prayerPreferences.reminderLeadCustomLabel')}
                type="number"
                min={1}
                max={60}
                step={1}
                value={reminderLeadInputValue}
                disabled={reminderLeadQuery.isLoading || reminderLeadMutation.isPending}
                onChange={(event) => setReminderLeadDraft(event.target.value)}
                className="w-24 rounded-md border border-input bg-background px-2 py-1 text-sm disabled:cursor-not-allowed"
              />
              <Button
                variant="outline"
                size="sm"
                disabled={
                  reminderLeadQuery.isLoading ||
                  reminderLeadMutation.isPending ||
                  reminderLeadCustomInvalid
                }
                onClick={applyCustomReminderLead}
              >
                {t('settings.prayerPreferences.reminderLeadApply')}
              </Button>
            </div>
            {reminderLeadMutation.isError && (
              <p className="text-xs text-destructive" role="alert">
                {t('settings.prayerPreferences.reminderLeadSaveError')}
              </p>
            )}
          </fieldset>

          <Separator />

          {/* Per-prayer reminders */}
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">
              {t('settings.prayerPreferences.prayersTitle')}
            </legend>
            <p className="text-xs text-muted-foreground">
              {t('settings.prayerPreferences.prayersHint')}
            </p>
            <div className="space-y-3">
              {PRAYER_KEYS.map((key) => {
                const enabled = preferences.prayers[key];
                return (
                  <div key={key} className="flex items-center justify-between gap-4">
                    <div>
                      <p id={`settings-prayer-${key}-label`} className="text-sm font-medium">
                        {t(`settings.prayerPreferences.prayers.${key}.name` as const)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t(`settings.prayerPreferences.prayers.${key}.description` as const)}
                      </p>
                    </div>
                    <Button
                      variant={enabled ? 'default' : 'outline'}
                      size="sm"
                      aria-pressed={enabled}
                      aria-labelledby={`settings-prayer-${key}-label`}
                      disabled={preferencesUnavailable || prayersMutation.isPending}
                      onClick={() => togglePrayer(key)}
                    >
                      {enabled ? t('settings.toggleOn') : t('settings.toggleOff')}
                    </Button>
                  </div>
                );
              })}
            </div>
            {prayersMutation.isError && (
              <p className="text-xs text-destructive" role="alert">
                {t('settings.prayerPreferences.saveError', {
                  message: String(prayersMutation.error),
                })}
              </p>
            )}
          </fieldset>

          <Separator />

          {/* Adhan volume */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              {t('settings.prayerPreferences.volumeTitle')}
            </legend>
            <p className="text-xs text-muted-foreground">
              {t('settings.prayerPreferences.volumeHint')}
            </p>
            <audio
              ref={previewAudioRef}
              src={adhanSrc}
              preload="metadata"
              style={{ display: 'none' }}
              onEnded={() => setPreviewing(false)}
              data-testid="adhan-preview"
            >
              <track kind="captions" />
            </audio>
            <div className="flex items-center gap-3">
              <label htmlFor="settings-adhan-volume" className="shrink-0 text-sm">
                {t('settings.prayerPreferences.volume')}
              </label>
              <input
                id="settings-adhan-volume"
                type="range"
                min={0}
                max={100}
                step={1}
                value={volumeValue}
                disabled={preferencesUnavailable || volumeMutation.isPending}
                className="h-2 w-full cursor-pointer accent-emerald-600 disabled:cursor-not-allowed"
                onChange={(event) => setVolumeDraft(Number(event.target.value))}
                onPointerUp={commitVolume}
                onKeyUp={commitVolume}
                onBlur={commitVolume}
              />
              <output
                htmlFor="settings-adhan-volume"
                aria-live="polite"
                className="min-w-12 text-right text-sm tabular-nums"
              >
                {t('settings.prayerPreferences.volumeValue', { value: volumeValue })}
              </output>
            </div>
            <Button
              variant="outline"
              size="sm"
              aria-pressed={previewing}
              disabled={preferencesUnavailable}
              onClick={togglePreview}
            >
              {previewing
                ? t('settings.prayerPreferences.previewStop')
                : t('settings.prayerPreferences.previewPlay')}
            </Button>
            {volumeMutation.isError && (
              <p className="text-xs text-destructive" role="alert">
                {t('settings.prayerPreferences.saveError', {
                  message: String(volumeMutation.error),
                })}
              </p>
            )}
          </fieldset>

          <Separator />

          {/* Timezone override (FR-8) */}
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">
              {t('settings.prayerPreferences.timezoneTitle')}
            </legend>
            <div className="space-y-2">
              <Button
                variant={preferences.timezone.mode === 'location' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={preferences.timezone.mode === 'location'}
                disabled={preferencesUnavailable || timezoneMutation.isPending}
                onClick={() => {
                  setTimezoneDraft(null);
                  setTimezoneError(null);
                  timezoneMutation.mutate({ mode: 'location' });
                }}
              >
                {t('settings.prayerPreferences.timezoneUseLocation')}
              </Button>
              <p className="text-xs text-muted-foreground">
                {t('settings.prayerPreferences.timezoneUseLocationHint')}
              </p>
              {resolvedLocationQuery.data && (
                <p className="text-xs text-muted-foreground">
                  {t('settings.prayerPreferences.timezoneResolvedLocation', {
                    zone: resolvedLocationQuery.data.location_timezone,
                  })}
                </p>
              )}
            </div>

            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                saveTimezone();
              }}
            >
              <label htmlFor="settings-timezone-custom" className="text-sm font-medium">
                {t('settings.prayerPreferences.timezoneCustomLabel')}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="settings-timezone-custom"
                  type="text"
                  list="settings-timezone-suggestions"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={t('settings.prayerPreferences.timezoneCustomPlaceholder')}
                  value={timezoneInputValue}
                  disabled={preferencesUnavailable || timezoneMutation.isPending}
                  aria-invalid={timezoneError ? true : undefined}
                  aria-describedby={
                    timezoneError
                      ? 'settings-timezone-help settings-timezone-error'
                      : 'settings-timezone-help'
                  }
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                  onChange={(event) => {
                    setTimezoneDraft(event.target.value);
                    setTimezoneError(null);
                  }}
                />
                <datalist id="settings-timezone-suggestions">
                  {TIMEZONE_SUGGESTIONS.map((zone) => (
                    <option key={zone} value={zone} />
                  ))}
                </datalist>
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={
                    preferencesUnavailable ||
                    timezoneMutation.isPending ||
                    timezoneDraft === null ||
                    timezoneDraft.trim().length === 0
                  }
                >
                  {t('settings.prayerPreferences.timezoneSave')}
                </Button>
              </div>
              <p id="settings-timezone-help" className="text-xs text-muted-foreground">
                {preferences.timezone.mode === 'fixed' &&
                !resolvedLocationQuery.data?.timezone_fallback
                  ? t('settings.prayerPreferences.timezoneActiveFixed', {
                      zone: preferences.timezone.zone,
                    })
                  : t('settings.prayerPreferences.timezoneCustomHint')}
              </p>
              {timezoneError && (
                <p id="settings-timezone-error" className="text-xs text-destructive" role="alert">
                  {timezoneError}
                </p>
              )}
            </form>

            {resolvedLocationQuery.data?.timezone_fallback && (
              <p className="text-xs text-amber-700 dark:text-amber-400" role="status">
                {t('settings.prayerPreferences.timezoneFallback', {
                  zone: savedFixedZone || resolvedLocationQuery.data.timezone,
                  location: resolvedLocationQuery.data.location_timezone,
                })}
              </p>
            )}
            {timezoneMutation.isError && (
              <p className="text-xs text-destructive" role="alert">
                {t('settings.prayerPreferences.saveError', {
                  message: String(timezoneMutation.error),
                })}
              </p>
            )}
          </fieldset>

          <Separator />

          {/* High-latitude rule (FR-8) */}
          <div className="space-y-2">
            <label htmlFor="settings-high-latitude" className="text-sm font-medium">
              {t('settings.prayerPreferences.highLatitude')}
            </label>
            <p className="text-xs text-muted-foreground">
              {t('settings.prayerPreferences.highLatitudeHint')}
            </p>
            <select
              id="settings-high-latitude"
              value={preferences.high_latitude_rule}
              disabled={preferencesUnavailable || highLatitudeMutation.isPending}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
              onChange={(event) => {
                if (isHighLatitudeRule(event.target.value)) {
                  highLatitudeMutation.mutate(event.target.value);
                }
              }}
            >
              {HIGH_LATITUDE_RULES.map((rule) => (
                <option key={rule} value={rule}>
                  {t(`settings.prayerPreferences.highLatitudeRules.${rule}.label` as const)}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              {t(
                `settings.prayerPreferences.highLatitudeRules.${preferences.high_latitude_rule}.description` as const,
              )}
            </p>
            {highLatitudeMutation.isError && (
              <p className="text-xs text-destructive" role="alert">
                {t('settings.prayerPreferences.saveError', {
                  message: String(highLatitudeMutation.error),
                })}
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
