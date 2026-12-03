import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import type { VisitorItemCardSnapshot } from "@hako/shared";

import {
  OFFICIAL_CHINESE_NOTICE,
  PRIVATE_HOUSE_RULE_NOTICE,
  type VisitorItemInspectCopy,
} from "./visitorItemCopy.ts";
import { UiIcon } from "./UiIcon.tsx";

type InspectionLanguage = "en" | "zh";

export function VisitorItemInspectDialog({
  card,
  copy,
  imageUrl,
  availability,
  canUse,
  reason,
  privateHouseRule,
  busy,
  onSelect,
  onClose,
  returnFocus,
}: {
  card: VisitorItemCardSnapshot;
  copy: VisitorItemInspectCopy;
  imageUrl: string | undefined;
  availability: string;
  canUse: boolean;
  reason: string | null;
  privateHouseRule: boolean;
  busy: boolean;
  onSelect: () => void;
  onClose: () => void;
  returnFocus: HTMLButtonElement | null;
}) {
  const [language, setLanguage] = useState<InspectionLanguage>("en");
  const [imageFailed, setImageFailed] = useState(false);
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

  const effect =
    language === "en" ? copy.effectEn : copy.effectZh;
  const warning =
    language === "en" ? copy.warningEn : copy.warningZh;
  const title = language === "en" ? copy.titleEn : copy.titleZh;
  const canSubmit = canUse && !busy;
  const availabilityReason =
    reason ??
    (canUse
      ? "当前可以选择此卡进入目标选择。"
      : "此卡当前仅可查看，不能选择使用。");

  return (
    <div
      className="visitor-item-inspect-backdrop"
      data-testid="visitor-item-inspect-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        ref={dialogRef}
        className="visitor-item-inspect-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={trapFocus}
      >
        <div className="visitor-item-inspect-art">
          {imageUrl && !imageFailed ? (
            <img
              src={imageUrl}
              alt={copy.titleEn}
              onError={() => setImageFailed(true)}
            />
          ) : (
            <div
              className="visitor-item-inspect-art-fallback"
              role="img"
              aria-label={`${copy.titleEn} 卡图暂时无法显示`}
            >
              <span>{card.id}</span>
              <strong>CARD ART UNAVAILABLE</strong>
              <em>卡图暂时无法显示</em>
            </div>
          )}
        </div>

        <div className="visitor-item-inspect-copy">
          <header className="visitor-item-inspect-header">
            <div>
              <p className="visitor-item-inspect-kicker">
                VISITOR ITEM · {card.id}
              </p>
              <h2 id={titleId}>{title}</h2>
              {language === "zh" && title !== copy.titleEn ? (
                <p className="visitor-item-inspect-original-title">
                  {copy.titleEn}
                </p>
              ) : null}
              <dl className="visitor-item-inspect-metadata">
                <div>
                  <dt>编号</dt>
                  <dd>{card.officialNumber ?? card.id}</dd>
                </div>
                <div>
                  <dt>类别</dt>
                  <dd>{card.group === "basic" ? "基础物品" : "进阶物品"}</dd>
                </div>
                <div>
                  <dt>来源</dt>
                  <dd>
                    <span className="ui-inline-state">
                      {privateHouseRule ? (
                        <UiIcon
                          id="badge-private-house-rule"
                          size={112}
                        />
                      ) : null}
                      <span>
                        {privateHouseRule
                          ? PRIVATE_HOUSE_RULE_NOTICE
                          : "官方卡面文本"}
                      </span>
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>状态</dt>
                  <dd>{availability}</dd>
                </div>
              </dl>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              className="visitor-item-inspect-close"
              aria-label="关闭 Visitor Item 检视"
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
              {privateHouseRule
                ? PRIVATE_HOUSE_RULE_NOTICE
                : OFFICIAL_CHINESE_NOTICE}
            </p>
            <p className="visitor-item-inspect-effect">{effect}</p>
            {warning ? (
              <p className="visitor-item-inspect-warning">{warning}</p>
            ) : null}
          </div>

          <footer className="visitor-item-inspect-actions">
            <p aria-live="polite">
              {!canUse ? (
                <UiIcon id="status-unavailable" size={18} />
              ) : null}
              {availabilityReason}
            </p>
            <button
              type="button"
              className="primary-button"
              disabled={!canSubmit}
              onClick={onSelect}
            >
              {busy ? "提交中…" : "选择使用"}
            </button>
          </footer>
        </div>
      </section>
    </div>
  );
}
