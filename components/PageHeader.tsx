import React from 'react';
import { ToolDefinition, itemIconUrl } from '../config/tools';

interface PageHeaderProps {
    tool: ToolDefinition;
    /** Overrides the tool's description. */
    subtitle?: React.ReactNode;
    /** Right-aligned content, e.g. status or actions. */
    actions?: React.ReactNode;
}

/** Consistent page header: item artwork, title and subtitle. */
const PageHeader: React.FC<PageHeaderProps> = ({ tool, subtitle, actions }) => (
    <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between animate-fade-in">
        <div className="flex items-center gap-4">
            <div
                className="relative grid h-12 w-12 sm:h-14 sm:w-14 shrink-0 place-items-center rounded-xl border border-osrs-border bg-osrs-card shadow-stone"
                style={{ boxShadow: `inset 0 0 24px -8px rgb(${tool.accentRgb} / 0.45)` }}
            >
                {tool.itemId ? (
                    <img
                        src={itemIconUrl(tool.itemId)}
                        alt=""
                        className="h-9 w-9 object-contain [image-rendering:pixelated] drop-shadow-[0_2px_2px_rgb(0_0_0/0.6)]"
                    />
                ) : (
                    <tool.icon className={`h-7 w-7 ${tool.accent}`} />
                )}
            </div>
            <div>
                <h1 className="page-title leading-tight">{tool.title}</h1>
                <p className="mt-1 text-sm text-gray-400 max-w-2xl">{subtitle ?? tool.description}</p>
            </div>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
);

export default PageHeader;
