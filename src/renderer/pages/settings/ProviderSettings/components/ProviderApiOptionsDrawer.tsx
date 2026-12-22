import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { HelpTooltip, PageSidePanelItem, Switch } from '@cherrystudio/ui'
import { useProvider } from '@renderer/hooks/useProvider'
import { toast } from '@renderer/services/toast'
import { ENDPOINT_TYPE } from '@shared/data/types/model'
import type { EndpointDialect } from '@shared/data/types/provider'
import { resolveEndpointDialect } from '@shared/utils/provider'

import ProviderSettingsDrawer from '../primitives/ProviderSettingsDrawer'
import { getProviderApiOptionsVisibility } from '../utils/providerApiOptions'

interface ProviderApiOptionsDrawerProps {
  providerId: string
  open: boolean
  onClose: () => void
}

type DialectKey = keyof EndpointDialect

interface ApiOption {
  key: DialectKey
  label: string
  help: string
}

function apiOptionId(providerId: string, key: string): string {
  return `provider-api-option-${providerId}-${key}`
}

function OptionTitle({ id, label, help }: { id: string; label: string; help: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <label htmlFor={id} className="min-w-0 cursor-pointer truncate">
        {label}
      </label>
      <HelpTooltip content={help} />
    </span>
  )
}

export default function ProviderApiOptionsDrawer({ providerId, open, onClose }: ProviderApiOptionsDrawerProps) {
  const { t } = useTranslation()
  const { provider, updateProvider } = useProvider(providerId)

  const endpointType = provider?.defaultChatEndpoint ?? undefined
  const dialect = provider
    ? resolveEndpointDialect(provider, endpointType)
    : { streamOptions: true, developerRole: false, reasoningSummary: false }

  const openAIOptions = useMemo<ApiOption[]>(
    () => [
      {
        key: 'developerRole',
        label: t('settings.provider.api.options.developer_role.label'),
        help: t('settings.provider.api.options.developer_role.help')
      },
      {
        key: 'streamOptions',
        label: t('settings.provider.api.options.stream_options.label'),
        help: t('settings.provider.api.options.stream_options.help')
      },
      {
        key: 'reasoningSummary',
        label: t('settings.provider.api.options.reasoning_summary.label'),
        help: t('settings.provider.api.options.reasoning_summary.help')
      }
    ],
    [t]
  )

  const options = useMemo<ApiOption[]>(() => {
    if (!provider) {
      return []
    }

    const visibility = getProviderApiOptionsVisibility(provider)
    if (!visibility.showDialectSettings) {
      return []
    }

    if (!visibility.isOpenAIProvider || endpointType === undefined) {
      return []
    }

    if (endpointType === ENDPOINT_TYPE.OPENAI_CHAT_COMPLETIONS) {
      return openAIOptions.filter(({ key }) => key !== 'reasoningSummary')
    }
    if (endpointType === ENDPOINT_TYPE.OPENAI_RESPONSES) {
      return openAIOptions.filter(({ key }) => key !== 'streamOptions')
    }
    return openAIOptions.filter(({ key }) => key === 'developerRole')
  }, [endpointType, openAIOptions, provider])

  const handleSaveError = useCallback(() => {
    toast.error(t('settings.provider.save_failed'))
  }, [t])

  const updateDialect = useCallback(
    (key: DialectKey, checked: boolean) => {
      if (!provider || !endpointType) {
        return
      }
      const endpointConfig = provider.endpointConfigs?.[endpointType] ?? {}
      updateProvider({
        endpointConfigs: {
          ...provider.endpointConfigs,
          [endpointType]: {
            ...endpointConfig,
            dialect: { ...endpointConfig.dialect, [key]: checked }
          }
        }
      }).catch(handleSaveError)
    },
    [endpointType, handleSaveError, provider, updateProvider]
  )

  if (!provider) {
    return <ProviderSettingsDrawer open={open} onClose={onClose} title={t('settings.provider.api.options.label')} />
  }

  return (
    <ProviderSettingsDrawer
      open={open}
      onClose={onClose}
      title={t('settings.provider.api.options.label')}
      headerClassName="px-6 pt-4 pb-2"
      bodyClassName="space-y-0 px-6 pt-1 pb-6">
      <div className="flex min-w-0 flex-col gap-4">
        {options.length > 0 ? (
          <div className="flex flex-col gap-4">
            {options.map((item) => {
              const id = apiOptionId(providerId, item.key)
              return (
                <PageSidePanelItem
                  key={item.key}
                  title={<OptionTitle id={id} label={item.label} help={item.help} />}
                  action={
                    <Switch
                      id={id}
                      checked={dialect[item.key]}
                      onCheckedChange={(checked) => updateDialect(item.key, checked)}
                    />
                  }
                />
              )
            })}
          </div>
        ) : null}
      </div>
    </ProviderSettingsDrawer>
  )
}
