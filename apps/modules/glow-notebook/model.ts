import { DataTypes, Model } from "sequelize";
import { SequelizeConnection } from "../../core/database/connection";
import { baseColumns, baseModelOptions } from "../../core/database/base-model";

export class GlowNotebookGroupModel extends Model {}
GlowNotebookGroupModel.init(
    {
        ...baseColumns(),
        section: { type: DataTypes.STRING(64), allowNull: false, defaultValue: "General" },
        parentId: {
            type: DataTypes.STRING(26),
            allowNull: true,
            field: "parent_id",
        },
        name: { type: DataTypes.STRING(120), allowNull: false },
        sortOrder: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
            field: "sort_order",
        },
        familyCode: {
            type: DataTypes.STRING(32),
            allowNull: false,
            defaultValue: "FAM_RAYHAN",
            field: "family_code",
        },
        userId: {
            type: DataTypes.STRING(26),
            allowNull: true,
            field: "user_id",
        },
    },
    baseModelOptions(SequelizeConnection.main, "glow_notebook_groups"),
);

export class GlowNotebookPageModel extends Model {}
GlowNotebookPageModel.init(
    {
        ...baseColumns(),
        category: { type: DataTypes.STRING(64), allowNull: false, defaultValue: "General" },
        groupId: {
            type: DataTypes.STRING(26),
            allowNull: true,
            field: "group_id",
        },
        title: { type: DataTypes.STRING(255), allowNull: false },
        content: { type: DataTypes.TEXT, allowNull: false, defaultValue: "" },
        sortOrder: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
            field: "sort_order",
        },
        familyCode: {
            type: DataTypes.STRING(32),
            allowNull: false,
            defaultValue: "FAM_RAYHAN",
            field: "family_code",
        },
        userId: {
            type: DataTypes.STRING(26),
            allowNull: true,
            field: "user_id",
        },
    },
    baseModelOptions(SequelizeConnection.main, "glow_notebook_pages"),
);
