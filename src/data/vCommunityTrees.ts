import type { TreeKind } from '../lib/treeModels'

type Tree = [kind: TreeKind, x: number, y: number, size: number]

/**
 * The trees of V Community, where the view from above on Google Maps has them, in reference pixels. Sizes of those in the
 * paving are a scale, and of the others from 0 to 1 between the smallest and the largest of their kind.
 */
export const V_COMMUNITY_TREES: { paved: Tree[]; garden: Tree[] } = {
  paved: [
    // Between the lanes and the rows of cars.
    ['round', 955, -52, 0.6],
    ['round', 955, -30, 0.7],
    ['round', 956, -8, 0.66],
    ['round', 957, 14, 0.6],
    // Around the small shops.
    ['round', 993, -62, 0.55],
    ['layered', 992, -40, 0.7],
    ['round', 990, -20, 0.6],
    ['layered', 1026, -18, 0.6],
    // Before the restaurants: the big one stands in front of the southern screen.
    ['round', 1062, -12, 0.6],
    ['round', 1052, 14, 0.95],
    ['layered', 1046, -44, 0.5],
    // The yard, and west of the lane.
    ['round', 907, -109, 0.8],
    ['narrow', 899, -84, 0.7],
    ['round', 1072, -96, 0.75],
  ],
  garden: [
    // The three big ones on the lawn before the balcony.
    ['spreading', 1158, 14, 1],
    ['spreading', 1150, 56, 0.7],
    ['spreading', 1204, -30, 0.8],
    // Between the lawn and the lake.
    ['round', 1212, 30, 0.9],
    ['spreading', 1216, 56, 0.6],
    ['round', 1206, 82, 1],
    ['layered', 1230, 78, 0.8],
    ['spreading', 1232, 110, 0.7],
    ['round', 1200, 108, 0.9],
    ['round', 1176, 98, 0.8],
    ['layered', 1140, 78, 0.8],
    // The thick of it, where the crowns touch.
    ['spreading', 1166, -22, 0.5],
    ['round', 1208, -10, 0.9],
    ['spreading', 1222, -46, 0.7],
    ['round', 1238, -34, 0.6],
    ['round', 1176, 44, 0.6],
    ['spreading', 1210, 14, 0.4],
    ['round', 1228, 26, 0.8],
    ['round', 1164, 78, 0.9],
    ['spreading', 1184, 64, 0.7],
    ['round', 1140, 100, 0.9],
    ['spreading', 1174, 116, 0.8],
    ['round', 1196, 88, 0.7],
    ['round', 1218, 96, 0.7],
    ['round', 1236, 134, 0.8],
    ['spreading', 1112, 142, 0.6],
    ['round', 1080, 140, 0.9],
    ['round', 1196, 160, 0.8],
    // South of the shops, down to the campus.
    ['spreading', 1154, 122, 0.8],
    ['round', 1124, 126, 0.9],
    ['round', 1098, 128, 0.7],
    ['round', 1062, 122, 0.8],
    ['spreading', 1186, 136, 0.9],
    ['round', 1216, 144, 0.8],
    ['spreading', 1126, 158, 0.6],
    ['round', 1156, 160, 0.7],
    // North, towards the highway.
    ['round', 1180, -56, 0.8],
    ['spreading', 1212, -66, 0.8],
    ['round', 1238, -56, 0.8],
    ['layered', 1188, -78, 0.7],
    ['round', 1128, -134, 0.6],
    ['layered', 1200, -136, 0.4],
    ['round', 1094, -176, 0.5],
    // West of V Community, by V Residence.
    ['round', 1012, 126, 0.8],
    ['round', 966, 112, 0.8],
    ['round', 930, 108, 0.8],
    ['layered', 896, 106, 0.8],
  ],
}
