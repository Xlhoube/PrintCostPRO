import { useState } from "react";
import {
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Hammer,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import type { UpdateCheckResult, UpdateRepoConfig } from "@/src/lib/updateConfig";

interface UpdateModalProps {
  open: boolean;
  onClose: () => void;
  updateRepo: UpdateRepoConfig | null;
  updateInfo: UpdateCheckResult | null;
  checking: boolean;
  checkError: string | null;
  onCheckNow: () => void;
  onIgnoreVersion: (sha: string) => void;
  onMarkUpdated: (sha: string) => void;
  onOpenGitHubConfig: () => void;
}

export function UpdateModal({
  open,
  onClose,
  updateRepo,
  updateInfo,
  checking,
  checkError,
  onCheckNow,
  onIgnoreVersion,
  onMarkUpdated,
  onOpenGitHubConfig,
}: UpdateModalProps) {
  const isElectron = Boolean(window.orbitDesktop?.isElectron);
  const [updatingDesktop, setUpdatingDesktop] = useState(false);
  const [desktopLog, setDesktopLog] = useState<string | null>(null);
  const [desktopOk, setDesktopOk] = useState<boolean | null>(null);

  if (!open) return null;

  async function handleDesktopUpdateAndBuild() {
    if (!window.orbitDesktop?.updateAndBuildExe || updatingDesktop) return;
    setUpdatingDesktop(true);
    setDesktopOk(null);
    setDesktopLog("Baixando atualizações (git pull), instalando dependências e compilando novo .exe...");
    try {
      const res = await window.orbitDesktop.updateAndBuildExe();
      setDesktopOk(res.ok);
      setDesktopLog(
        res.ok
          ? res.output || "Orbit IDE atualizado e novo .exe gerado em release/."
          : res.error || "Falha ao atualizar e gerar o .exe."
      );
      if (res.ok && updateInfo?.remoteSha) {
        onMarkUpdated(updateInfo.remoteSha);
      }
    } catch (err) {
      setDesktopOk(false);
      setDesktopLog(err instanceof Error ? err.message : "Erro durante atualização.");
    } finally {
      setUpdatingDesktop(false);
    }
  }

  function handleOpenExternal(url: string) {
    if (window.orbitDesktop?.openExternal) {
      void window.orbitDesktop.openExternal(url);
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  const shortRemoteSha = updateInfo?.remoteSha ? updateInfo.remoteSha.slice(0, 7) : "—";
  const formattedDate = updateInfo?.commitDate
    ? new Date(updateInfo.commitDate).toLocaleString("pt-BR")
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            {updateInfo?.updateAvailable ? (
              <ArrowUpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            )}
            <h2
              id="update-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {updateInfo?.updateAvailable
                ? "Nova Atualização Disponível"
                : "Atualizações do Orbit IDE"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-600 dark:text-slate-400">
          {!updateRepo ? (
            <div className="space-y-3">
              <p className="leading-relaxed">
                Nenhum repositório GitHub está configurado para monitorar atualizações do Orbit IDE ainda.
              </p>
              <p className="leading-relaxed">
                Abra <strong>GitHub</strong> no topo, selecione a aba{" "}
                <strong>Código do Orbit IDE</strong> e envie o aplicativo para o seu repositório — a partir daí, novos commits ou versões exibirão este popup automaticamente.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGitHubConfig();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
              >
                Configurar via GitHub
              </button>
            </div>
          ) : (
            <>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-slate-800 dark:text-slate-200 font-medium">
                    {updateRepo.owner}/{updateRepo.repo} ({updateRepo.branch})
                  </span>
                  <button
                    type="button"
                    disabled={checking}
                    onClick={onCheckNow}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${checking ? "animate-spin" : ""}`} />
                    {checking ? "Verificando..." : "Verificar agora"}
                  </button>
                </div>

                {updateInfo && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 tabular-nums">
                    <div>
                      <div className="text-[11px] text-slate-500">Versão local</div>
                      <div className="font-mono text-slate-900 dark:text-slate-100">
                        v{updateInfo.currentVersion}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Remoto (GitHub)</div>
                      <div className="font-mono text-slate-900 dark:text-slate-100">
                        {updateInfo.remoteVersion ? `v${updateInfo.remoteVersion}` : "—"}{" "}
                        <span className="text-slate-500">({shortRemoteSha})</span>
                      </div>
                    </div>
                  </div>
                )}

                {updateInfo?.commitMessage && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-0.5">
                    <div className="text-[11px] text-slate-500">Último commit no GitHub:</div>
                    <div className="text-slate-800 dark:text-slate-200 font-medium">
                      {updateInfo.commitMessage}
                    </div>
                    {formattedDate && (
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {formattedDate}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {checkError && (
                <div
                  role="alert"
                  className="px-3 py-2.5 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
                >
                  {checkError}
                </div>
              )}

              {updateInfo && !updateInfo.updateAvailable && !checkError && (
                <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
                  Seu Orbit IDE já está na versão mais recente deste repositório.
                </div>
              )}

              {updateInfo?.updateAvailable && (
                <div className="space-y-2.5">
                  {isElectron ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={updatingDesktop}
                        onClick={handleDesktopUpdateAndBuild}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white transition-colors"
                      >
                        {updatingDesktop ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Atualizando e gerando .exe...
                          </>
                        ) : (
                          <>
                            <Hammer className="w-3.5 h-3.5" />
                            Atualizar e Recompilar .exe
                          </>
                        )}
                      </button>

                      {updateInfo.exeDownloadUrl && (
                        <button
                          type="button"
                          onClick={() => handleOpenExternal(updateInfo.exeDownloadUrl!)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Baixar .exe da Release
                        </button>
                      )}

                      {desktopOk && (
                        <button
                          type="button"
                          onClick={() => void window.orbitDesktop?.openReleaseFolder?.()}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          Abrir release/
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href="/api/download-source"
                        download="orbit-ide-desktop.zip"
                        onClick={() => {
                          if (updateInfo.remoteSha) onMarkUpdated(updateInfo.remoteSha);
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Baixar Atualização (.zip + .bat)
                      </a>

                      {(updateInfo.exeDownloadUrl || updateInfo.releaseUrl) && (
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenExternal(
                              updateInfo.exeDownloadUrl || updateInfo.releaseUrl!
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {updateInfo.exeDownloadUrl ? "Baixar .exe (GitHub)" : "Ver Release"}
                        </button>
                      )}
                    </div>
                  )}

                  {desktopLog && (
                    <pre
                      className={`p-3 rounded-lg border font-mono text-[11px] max-h-40 overflow-auto whitespace-pre-wrap ${
                        desktopOk === false
                          ? "border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {desktopLog}
                    </pre>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F141F]">
          <div className="flex items-center gap-3">
            {updateInfo?.repoUrl && (
              <button
                type="button"
                onClick={() => handleOpenExternal(updateInfo.repoUrl)}
                className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
              >
                Abrir no GitHub <ExternalLink className="w-3 h-3" />
              </button>
            )}
            {updateInfo?.updateAvailable && updateInfo.remoteSha && (
              <button
                type="button"
                onClick={() => {
                  onIgnoreVersion(updateInfo.remoteSha);
                  onClose();
                }}
                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Ignorar esta atualização
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {updateInfo?.updateAvailable ? "Lembrar depois" : "Fechar"}
          </button>
        </div>
      </div>
    </div>
  );
}
