import { describe, expect, test } from "bun:test";
import { validateGroupHierarchy, type NotebookGroupNode } from "./service";

describe("Glow Notebook Group Hierarchy Validation", () => {
    const sampleGroups: NotebookGroupNode[] = [
        { id: "grp_1", section: "Trading", parent_id: null, name: "Metode: ICT One For All", sort_order: 0 },
        { id: "grp_2", section: "Trading", parent_id: "grp_1", name: "Strategi penerapan", sort_order: 0 },
        { id: "grp_3", section: "Trading", parent_id: null, name: "Teknikal", sort_order: 1 },
    ];

    test("allows creating level-1 group under section and level-2 sub-group under level-1 group", () => {
        expect(
            validateGroupHierarchy({
                groups: sampleGroups,
                targetSection: "Trading",
                targetParentId: null,
            }).ok,
        ).toBe(true);

        const sub = validateGroupHierarchy({
            groups: sampleGroups,
            targetSection: "Trading",
            targetParentId: "grp_1",
        });
        expect(sub).toEqual({ ok: true, resolvedSection: "Trading" });
    });

    test("rejects level-3 nesting beyond 2 group levels", () => {
        const res = validateGroupHierarchy({
            groups: sampleGroups,
            targetSection: "Trading",
            targetParentId: "grp_2",
        });
        expect(res.ok).toBe(false);
    });

    test("prevents moving a group into itself or its descendant", () => {
        const selfMove = validateGroupHierarchy({
            groups: sampleGroups,
            movingGroupId: "grp_1",
            targetSection: "Trading",
            targetParentId: "grp_1",
        });
        expect(selfMove.ok).toBe(false);

        const descMove = validateGroupHierarchy({
            groups: sampleGroups,
            movingGroupId: "grp_1",
            targetSection: "Trading",
            targetParentId: "grp_2",
        });
        expect(descMove.ok).toBe(false);
    });

    test("prevents moving a group that already has children into another group", () => {
        const res = validateGroupHierarchy({
            groups: sampleGroups,
            movingGroupId: "grp_1",
            targetSection: "Trading",
            targetParentId: "grp_3",
        });
        expect(res.ok).toBe(false);
    });
});
