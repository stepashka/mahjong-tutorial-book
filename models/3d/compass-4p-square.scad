// compass-4p-square.scad
// 4-player square compass base (mm) — sized for Bambu Lab A1 Mini (180x180mm bed)

outer_size    = 154;
chamfer       = 4;
total_height  = 8;

paper_size    = 117;
paper_depth   = 0.8;

riichi_len    = 70;
riichi_wid    = 9.5;
riichi_depth  = 3;
riichi_offset = 67.5;

dice_len      = 22;  // holds TWO dice side by side
dice_wid      = 12;
dice_depth    = 5;
dice_along    = 49;  // offset from edge midpoint
dice_offset   = 67.5;

difference() {
  linear_extrude(height = total_height)
    polygon([
      [-outer_size/2+chamfer, -outer_size/2],
      [ outer_size/2-chamfer, -outer_size/2],
      [ outer_size/2, -outer_size/2+chamfer],
      [ outer_size/2,  outer_size/2-chamfer],
      [ outer_size/2-chamfer,  outer_size/2],
      [-outer_size/2+chamfer,  outer_size/2],
      [-outer_size/2,  outer_size/2-chamfer],
      [-outer_size/2, -outer_size/2+chamfer]
    ]);

  translate([0, 0, total_height - paper_depth])
    linear_extrude(height = paper_depth + 1)
      square([paper_size, paper_size], center = true);

  translate([0, riichi_offset, total_height - riichi_depth])
    linear_extrude(height = riichi_depth + 1)
      square([riichi_len, riichi_wid], center = true);
  translate([0, -riichi_offset, total_height - riichi_depth])
    linear_extrude(height = riichi_depth + 1)
      square([riichi_len, riichi_wid], center = true);
  translate([riichi_offset, 0, total_height - riichi_depth])
    linear_extrude(height = riichi_depth + 1)
      square([riichi_wid, riichi_len], center = true);
  translate([-riichi_offset, 0, total_height - riichi_depth])
    linear_extrude(height = riichi_depth + 1)
      square([riichi_wid, riichi_len], center = true);

  translate([dice_along, -dice_offset, total_height - dice_depth])
    linear_extrude(height = dice_depth + 1)
      square([dice_len, dice_wid], center = true);
  translate([-dice_along, -dice_offset, total_height - dice_depth])
    linear_extrude(height = dice_depth + 1)
      square([dice_len, dice_wid], center = true);
}
