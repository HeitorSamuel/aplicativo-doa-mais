import {
  Accessibility,
  Check,
  Contrast,
  Eye,
  Feather,
  Moon,
  RotateCcw,
  ScanEye,
  Sparkles,
  Square,
  Volume2,
  type LucideIcon,
} from "lucide-react"
import { activePreferenceCount, nextFontScale, type AppPreferences, type BooleanPreferenceKey, type UpdatePreference } from "../lib/app-settings"

type Props = {
  preferences: AppPreferences
  onChange: UpdatePreference
  onReset: () => void
  onClose: () => void
  voiceSupported: boolean
  speaking: boolean
  speechError: string
  onRead: () => void
  onStop: () => void
}
function Option({
  icon: Icon,
  title,
  description,
  checked,
  disabled = false,
  onChange,
}: {
  icon: LucideIcon
  title: string
  description: string
  checked: boolean
  disabled?: boolean
  onChange: () => void
}) {
  return (
    <button
      className="settings-option"
      role="switch"
      aria-label={title}
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
    >
      <span className="settings-option-icon">
        <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
      </span>
      <span className="settings-option-copy">
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
      <span
        className={`settings-switch ${checked ? "is-on" : ""}`}
        aria-hidden="true"
      >
        <span>{checked && <Check size={11} />}</span>
      </span>
    </button>
  )
}
export default function AppSettings({
  preferences,
  onChange,
  onReset,
  onClose,
  voiceSupported,
  speaking,
  speechError,
  onRead,
  onStop,
}: Props) {
  const option = (
    key: BooleanPreferenceKey,
    icon: LucideIcon,
    title: string,
    description: string,
    disabled = false,
  ) => (
    <Option
      key={key}
      icon={icon}
      title={title}
      description={description}
      checked={preferences[key]}
      disabled={disabled}
      onChange={() => onChange(key, !preferences[key])}
    />
  )
  const active = activePreferenceCount(preferences)
  return (
    <div className="app-settings">
      <div className="settings-intro">
        <span className="settings-intro-icon">
          <Accessibility size={26} aria-hidden="true" />
        </span>
        <div>
          <h3>Doa+ do seu jeito</h3>
          <p>
            Escolha o que facilita seu uso. As mudanças são aplicadas na hora.
          </p>
        </div>
      </div>
      <section className="settings-section">
        <h3>Acessibilidade audiovisual</h3>
        <div className="settings-options">
          {option(
            "readAloud",
            Volume2,
            "Leitura em voz alta",
            voiceSupported
              ? "Ativa o botão Ouvir tela. Usa a voz disponível no aparelho ou navegador."
              : "Indisponível neste navegador. Você pode usar o leitor de tela do aparelho.",
            !voiceSupported,
          )}
          {option(
            "visualAlerts",
            Eye,
            "Avisos visuais reforçados",
            "Destaca mensagens e mantém as confirmações visíveis por mais tempo. Sem piscar.",
          )}
          {option(
            "highContrast",
            Contrast,
            "Alto contraste",
            "Reforça textos, bordas e marcadores sem remover as cores de ruas, parques e água do mapa.",
          )}
          {option(
            "reducedMotion",
            ScanEye,
            "Reduzir movimentos",
            "Evita animações da interface e deslocamentos animados do mapa.",
          )}
        </div>
        {preferences.readAloud && voiceSupported && (
          <div className="settings-voice-test" data-audio-ignore>
            <button className="secondary" onClick={speaking ? onStop : onRead}>
              {speaking ? (
                <Square size={16} aria-hidden="true" />
              ) : (
                <Volume2 size={18} aria-hidden="true" />
              )}
              {speaking ? "Parar leitura" : "Testar leitura em voz alta"}
            </button>
            {speechError && <p role="status">{speechError}</p>}
          </div>
        )}
      </section>
      <section className="settings-section">
        <h3>Aparência e facilidade</h3>
        <div className="settings-options">
          {option(
            "darkMode",
            Moon,
            "Tema escuro",
            "Paleta escura suavizada. Desative para usar o tema claro; não é o modo leve de desempenho.",
          )}
          {option(
            "simpleMode",
            Sparkles,
            "Versão simplificada",
            "Textos maiores, botões com nome e instruções mais diretas.",
          )}
        </div>
        <p className="settings-note">
          O alto contraste tem prioridade sobre as cores do tema.
        </p>
      </section>
      <section className="settings-section settings-font-section">
        <h3>Tamanho do texto</h3>
        <div className="settings-font-controls" role="group" aria-label="Tamanho do texto">
          <button className="secondary" aria-label="Diminuir fonte" disabled={preferences.fontScale === 100} onClick={() => onChange("fontScale", nextFontScale(preferences.fontScale, -1))}>A−</button>
          <output aria-live="polite" aria-label="Tamanho atual do texto">{preferences.fontScale}%</output>
          <button className="secondary" aria-label="Aumentar fonte" disabled={preferences.fontScale === 200} onClick={() => onChange("fontScale", nextFontScale(preferences.fontScale, 1))}>A+</button>
        </div>
        <p className="settings-note">Ajusta os textos da interface entre 100% e 200%. O zoom do mapa continua disponível para ampliar os detalhes cartográficos.</p>
        <button className="settings-font-reset" onClick={() => onChange("fontScale", 100)}>Restaurar tamanho do texto</button>
      </section>
      <section className="settings-section">
        <h3>Desempenho</h3>
        <div className="settings-options">
          {option(
            "lightMode",
            Feather,
            "Versão light",
            "Modo leve de desempenho, não tema claro: mapa e fotos sob demanda, menor resolução gráfica e sem animações. Todas as funções continuam disponíveis.",
          )}
        </div>
      </section>
      <div className="settings-preview">
        <strong>Uma interface mais confortável</strong>
        <p>
          Suas escolhas podem ser combinadas. Busca, rotas, campanhas e
          conversas continuam disponíveis.
        </p>
        <span role="status">
          {active === 0
            ? "Configurações padrão"
            : `${active} ${active === 1 ? "ajuste ativo" : "ajustes ativos"}`}
        </span>
      </div>
      <p className="settings-note">
        Neste protótipo, as preferências valem enquanto o app estiver aberto.
        Recarregar a página restaura o padrão.
      </p>
      <div className="settings-actions">
        <button className="secondary" onClick={onReset}>
          <RotateCcw size={16} aria-hidden="true" />
          Restaurar padrão
        </button>
        <button className="primary" onClick={onClose}>
          Voltar ao mapa
        </button>
      </div>
    </div>
  )
}
