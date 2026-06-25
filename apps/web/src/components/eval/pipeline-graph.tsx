export type NodeStatus = "idle" | "active" | "success" | "error";

export interface PipelineNode {
	detail?: string;
	durationMs?: number;
	id: string;
	label: string;
	status: NodeStatus;
}

export const INITIAL_NODES: PipelineNode[] = [
	{ id: "input", label: "Input", status: "idle" },
	{ id: "kb-ctx", label: "KB Context", status: "idle" },
	{ id: "llm", label: "LLM Call", status: "idle" },
	{ id: "parse", label: "JSON Parse", status: "idle" },
	{ id: "merge", label: "KB Merge", status: "idle" },
	{ id: "output", label: "Output", status: "idle" },
];

const STATUS_STYLES = {
	idle: { stroke: "#d1d5db", fill: "#f9fafb" },
	active: { stroke: "#3b82f6", fill: "#eff6ff" },
	success: { stroke: "#22c55e", fill: "#f0fdf4" },
	error: { stroke: "#ef4444", fill: "#fef2f2" },
} as const;

export function PipelineGraph({ nodes }: { nodes: PipelineNode[] }) {
	const nodeWidth = 100;
	const nodeHeight = 50;
	const gap = 40;
	const totalWidth = nodes.length * nodeWidth + (nodes.length - 1) * gap;
	const padding = 20;

	return (
		<svg
			className="w-full"
			viewBox={`0 0 ${totalWidth + padding * 2} ${nodeHeight + padding * 2 + 20}`}
		>
			{nodes.map((node, i) => {
				const x = padding + i * (nodeWidth + gap);
				const y = padding;
				const style = STATUS_STYLES[node.status];

				return (
					<g key={node.id}>
						{i < nodes.length - 1 && (
							<line
								stroke={nodes[i + 1]?.status !== "idle" ? "#3b82f6" : "#d1d5db"}
								strokeWidth={2}
								x1={x + nodeWidth}
								x2={x + nodeWidth + gap}
								y1={y + nodeHeight / 2}
								y2={y + nodeHeight / 2}
							/>
						)}

						<rect
							fill={style.fill}
							height={nodeHeight}
							rx={8}
							stroke={style.stroke}
							strokeWidth={2}
							width={nodeWidth}
							x={x}
							y={y}
						>
							{node.status === "active" && (
								<animate
									attributeName="stroke-opacity"
									dur="1s"
									repeatCount="indefinite"
									values="1;0.3;1"
								/>
							)}
						</rect>

						<text
							dominantBaseline="middle"
							fill="#374151"
							fontSize={11}
							fontWeight={500}
							textAnchor="middle"
							x={x + nodeWidth / 2}
							y={y + nodeHeight / 2}
						>
							{node.label}
						</text>

						{(node.detail || node.durationMs) && (
							<text
								dominantBaseline="hanging"
								fill="#6b7280"
								fontSize={9}
								textAnchor="middle"
								x={x + nodeWidth / 2}
								y={y + nodeHeight + 4}
							>
								{node.durationMs ? `${node.durationMs}ms` : node.detail}
							</text>
						)}
					</g>
				);
			})}
		</svg>
	);
}
