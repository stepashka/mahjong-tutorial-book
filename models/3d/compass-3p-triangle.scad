// compass-3p-triangle.scad
// 3-player truncated equilateral triangle compass base (mm) — sized for Bambu Lab A1 Mini (180x180mm bed)
// Outer footprint: ~169.0 x 146.4 mm | Inner paper triangle side = 117.91 mm (fits 114 mm cutout cleanly)

outer_side    = 182;
tip_cut       = 13;
total_height  = 8;
tri_height    = 157.6166;
centroid_y    = -52.5389;

paper_inset   = 18.5;
paper_depth   = 0.8;

riichi_len    = 70;
riichi_wid    = 9.5;
riichi_depth  = 3;
row_depth     = 9.5;  // depth from outer edge

dice_len      = 22;  // holds TWO dice side by side
dice_wid      = 12;
dice_depth    = 5;
dice_along    = 49;  // offset from edge midpoint

module eq_triangle(side) {
  h = side * sqrt(3) / 2;
  polygon([[-side/2,-h/3],[side/2,-h/3],[0,2*h/3]]);
}

module trunc_triangle(side, cut) {
  h = side * sqrt(3) / 2;
  polygon([
    [-side/2+cut, -h/3],
    [ side/2-cut, -h/3],
    [ side/2-cut*0.5, -h/3 + cut*sqrt(3)/2],
    [ cut*0.5, 2*h/3 - cut*sqrt(3)/2],
    [-cut*0.5, 2*h/3 - cut*sqrt(3)/2],
    [-side/2+cut*0.5, -h/3 + cut*sqrt(3)/2]
  ]);
}

module rect_on_edge(along, row_d, len, wid, ang) {
  rotate([0, 0, ang])
    translate([along, -row_d, 0])
      square([len, wid], center = true);
}

difference() {
  linear_extrude(height = total_height)
    trunc_triangle(outer_side, tip_cut);

  // Center paper triangle pocket
  translate([0, 0, total_height - paper_depth])
    linear_extrude(height = paper_depth + 1)
      offset(delta = -paper_inset)
        eq_triangle(outer_side);

  // 3 Riichi stick slots aligned parallel to all 3 outer edges
  for (ang = [0, 120, 240]) {
    rotate([0, 0, ang])
      translate([0, -row_depth, total_height - riichi_depth])
        linear_extrude(height = riichi_depth + 1)
          square([riichi_len, riichi_wid], center = true);
  }

  // 3 two-dice pockets beside each Riichi slot
  for (ang = [0, 120, 240]) {
    rotate([0, 0, ang])
      translate([dice_along, -row_depth, total_height - dice_depth])
        linear_extrude(height = dice_depth + 1)
          square([dice_len, dice_wid], center = true);
  }
}
