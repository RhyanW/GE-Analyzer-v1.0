import React from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, ShieldCheck, Zap } from 'lucide-react';
import { TOOLS, ToolDefinition, itemIconUrl } from '../config/tools';

const ToolCard: React.FC<{ tool: ToolDefinition; featured?: boolean }> = ({ tool, featured }) => (
    <Link
        to={tool.path}
        className={`group panel relative overflow-hidden p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-osrs-border-strong ${featured ? 'md:col-span-3' : 'md:col-span-2'}`}
        style={{ ['--accent' as string]: tool.accentRgb }}
    >
        {/* Accent glow in the corner, brighter on hover */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-40 blur-3xl transition-opacity duration-300 group-hover:opacity-80 bg-[rgb(var(--accent)/0.35)]" />

        <div className="relative flex h-full flex-col">
            <div className="mb-5 flex items-center justify-between">
                <div className="grid h-14 w-14 place-items-center rounded-xl border border-osrs-border bg-osrs-bg/60 shadow-[inset_0_0_20px_-6px_rgb(var(--accent)/0.6)]">
                    <img
                        src={itemIconUrl(tool.itemId!)}
                        alt=""
                        className="h-9 w-9 object-contain [image-rendering:pixelated] drop-shadow-[0_2px_2px_rgb(0_0_0/0.6)] transition-transform duration-200 group-hover:scale-110"
                    />
                </div>
                <tool.icon className={`h-5 w-5 ${tool.accent} opacity-60`} />
            </div>

            <h2 className="font-fantasy text-xl font-semibold tracking-wide text-osrs-text">{tool.title}</h2>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-gray-400">{tool.description}</p>

            <span className={`mt-5 inline-flex items-center gap-1.5 text-sm font-semibold ${tool.accent}`}>
                Open tool
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
        </div>
    </Link>
);

const HomePage: React.FC = () => {
    return (
        <div className="animate-fade-in">
            {/* Hero */}
            <section className="mx-auto max-w-3xl pt-4 pb-12 text-center md:pt-10">
                <span className="inline-flex items-center gap-2 rounded-full border border-osrs-green/30 bg-osrs-green/10 px-3 py-1 text-xs font-semibold text-osrs-green">
                    <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-osrs-green opacity-60" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-osrs-green" />
                    </span>
                    Live Grand Exchange data
                </span>
                <h1 className="mt-6 font-fantasy text-4xl font-bold leading-tight tracking-wide text-osrs-text md:text-6xl text-balance">
                    Make every <span className="bg-gradient-to-b from-osrs-gold-light to-osrs-orange bg-clip-text text-transparent">gold piece</span> count
                </h1>
                <p className="mx-auto mt-5 max-w-xl text-base text-gray-400 md:text-lg text-balance">
                    Flipping, alching, gear and progress tools for Old School RuneScape, powered by real-time Wiki prices.
                </p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                    <Link to="/flipper" className="btn-primary px-6 py-3 text-base">
                        Find flips <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link to="/skills" className="btn-secondary px-6 py-3 text-base">
                        Look up a player
                    </Link>
                </div>
            </section>

            {/* Tools */}
            <section className="grid grid-cols-1 gap-4 md:grid-cols-6 md:gap-5">
                {TOOLS.map((tool, i) => (
                    <ToolCard key={tool.path} tool={tool} featured={i < 2} />
                ))}
            </section>

            {/* Facts */}
            <section className="mt-12 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                {[
                    { icon: Activity, title: 'Real-time prices', text: 'Straight from the OSRS Wiki, refreshed every 5 minutes.' },
                    { icon: ShieldCheck, title: 'Tax-aware margins', text: '2% GE tax with the 5M cap and under-50 gp exemption.' },
                    { icon: Zap, title: 'Runs in your browser', text: 'No account, no API key. Alerts and history stay on your device.' },
                ].map(f => (
                    <div key={f.title} className="flex gap-3 rounded-lg border border-osrs-border/60 p-4">
                        <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-osrs-gold" />
                        <div>
                            <p className="font-semibold text-gray-200">{f.title}</p>
                            <p className="mt-1 text-gray-500">{f.text}</p>
                        </div>
                    </div>
                ))}
            </section>
        </div>
    );
};

export default HomePage;
