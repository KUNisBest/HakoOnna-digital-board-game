import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";

import type {
  CardInspectAction,
  CardInspectContent,
} from "./cardInspectCopy.ts";
import { CardInspectWarning } from "./CardInspectWarning.ts";

type InspectionLanguage = "en" | "zh";

export function CardInspectDialog({
  content,
  imageUrl,
  status,
  action,
  busy = false,
  onClose,
  returnFocus,
}: {
  content: CardInspectContent;
  imageUrl: string | undefined;
  status: string;
  action?: CardInspectAction;
  busy?: boolean;
  onClose: () => void;
  returnFocus: HTMLButtonElement | null;
}) {
  const [language, setLanguage] = useState<InspectionLanguage>("en");
  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const titleId = useId();
  const englishTabId = useId();
  const chineseTabId = useId();
  const effectPanelId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setImageFailed(false);
    setImageLoaded(false);
  }, [imageUrl]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
      if (returnFocus?.isConnected) {
        returnFocus.focus();
      }
    };
  }, [returnFocus]);

  const trapFocus = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab" || !dialogRef.current) {
      return;
    }
    const focusable = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => !element.hasAttribute("disabled"));
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const title = language === "en" ? content.titleEn : content.titleZh;
  const rule = language === "en" ? content.ruleEn : content.ruleZh;
  const warning =
    language === "en" ? content.warningEn : content.warningZh;
  const canSubmit = Boolean(action?.canUse) && !busy;

  return createPortal(
    <div
      className="visitor-item-inspect-backdrop"
      data-testid="card-inspect-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        ref={dialogRef}
        className="visitor-item-inspect-dialog card-inspect-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={trapFocus}
      >
        <div
          className="visitor-item-inspect-art"
          data-kind={content.kind}
        >
          {imageUrl && !imageFailed ? (
            <>
              <img
                src={imageUrl}
                alt={`${content.titleEn} 卡面`}
                width={1440}
                height={content.kind === "story" ? 1440 : 2160}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                data-loaded={imageLoaded ? "true" : "false"}
                onLoad={() => setImageLoaded(true)}
                onError={() => setImageFailed(true)}
              />
              {!imageLoaded ? (
                <div
                  className="visitor-item-inspect-loading"
                  role="status"
                >
                  <span aria-hidden="true">◉</span>
                  <strong>正在载入放大图</strong>
                </div>
              ) : null}
            </>
          ) : (
            <div
              className="visitor-item-inspect-art-fallback"
              role="img"
              aria-label={`${content.titleEn} 卡图暂时无法显示`}
            >
              <span>{content.id}</span>
              <strong>CARD ART UNAVAILABLE</strong>
              <em>卡图暂时无法显示</em>
            </div>
          )}
        </div>

        <div className="visitor-item-inspect-copy">
          <header className="visitor-item-inspect-header">
            <div>
              <p className="visitor-item-inspect-kicker">
                {content.categoryLabel} · {content.id}
              </p>
              <h2 id={titleId}>{title}</h2>
              {language === "zh" && title !== content.titleEn ? (
                <p className="visitor-item-inspect-original-title">
                  {content.titleEn}
                </p>
              ) : null}
              <dl className="visitor-item-inspect-metadata">
                <div>
                  <dt>编号</dt>
                  <dd>{content.number}</dd>
                </div>
                <div>
                  <dt>类别</dt>
                  <dd>{content.categoryLabel}</dd>
                </div>
                <div>
                  <dt>来源</dt>
                  <dd>{content.sourceLabel}</dd>
                </div>
                <div>
                  <dt>当前状态</dt>
                  <dd>{status}</dd>
                </div>
                {content.linkedDiary ? (
                  <div>
                    <dt>对应 Diary</dt>
                    <dd>
                      {content.linkedDiary.id} ·{" "}
                      {content.linkedDiary.unlocked ? "已解锁" : "未解锁"}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              className="visitor-item-inspect-close"
              aria-label={`关闭 ${content.kind === "power" ? "Power" : content.kind === "story" ? "故事板块" : "Visitor Item"} 检视`}
              onClick={onClose}
            >
              关闭
            </button>
          </header>

          <div
            className="visitor-item-inspect-tabs"
            role="tablist"
            aria-label="卡牌语言"
          >
            <button
              id={englishTabId}
              type="button"
              role="tab"
              aria-selected={language === "en"}
              aria-controls={effectPanelId}
              className={language === "en" ? "active" : ""}
              onClick={() => setLanguage("en")}
            >
              ENGLISH
            </button>
            <button
              id={chineseTabId}
              type="button"
              role="tab"
              aria-selected={language === "zh"}
              aria-controls={effectPanelId}
              className={language === "zh" ? "active" : ""}
              onClick={() => setLanguage("zh")}
            >
              中文提示
            </button>
          </div>

          <div
            id={effectPanelId}
            className="visitor-item-inspect-body"
            role="tabpanel"
            aria-labelledby={
              language === "en" ? englishTabId : chineseTabId
            }
          >
            <p className="visitor-item-inspect-translation-notice">
              {language === "zh"
                ? content.translationNotice
                : "ENGLISH · ORIGINAL CARD FACE"}
            </p>
            <p className="visitor-item-inspect-effect">{rule}</p>
            {content.linkedDiary ? (
              <p className="visitor-item-inspect-diary-pending">
                {content.linkedDiary.narrativeNotice}
              </p>
            ) : null}
          </div>

          <CardInspectWarning warning={warning} />

          <footer className="visitor-item-inspect-actions">
            <p aria-live="polite">
              {action?.reason ?? "此卡当前仅供查看，不会因打开检视而自动使用。"}
            </p>
            {action ? (
              <button
                type="button"
                className="primary-button"
                disabled={!canSubmit}
                onClick={action.onSelect}
              >
                {busy ? "提交中…" : action.label}
              </button>
            ) : (
              <span className="card-inspect-read-only">仅查看</span>
            )}
          </footer>
        </div>
      </section>
    </div>,
    document.body,
  );
}
