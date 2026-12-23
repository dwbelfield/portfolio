/* The H house: one set of measurements that drives the 3D model, the floor plans and the takeoff.
   Units are feet. x runs west to east (0-80), y runs front to rear (0-70), z is up from the ground floor.
   Room sizes are nominal. Outside walls are 13 in concrete and sit outside the room line. */
(function (root) {
  const W = 80, D = 70;
  const Z = { ground: 0, upper: 11, plate: 20, grade: -0.7 };

  const levels = {
    ground: {
      name: 'Ground floor', z: Z.ground, h: 10,
      rooms: [
        { id: 'mbed', n: 'In-law bedroom 1', r: [[0, 0, 14, 16]], f: 'plank', live: 1 },
        { id: 'mbath', n: 'Bath', r: [[14, 0, 24, 9]], f: 'tile', live: 1 },
        { id: 'mclo', n: 'Closet', r: [[14, 9, 24, 16]], f: 'plank', live: 1 },
        { id: 'sit', n: 'Shared sitting room + kitchenette', s: 'Sitting + kitchenette', r: [[0, 16, 24, 32]], f: 'plank', live: 1, at: [9.6, 28.4] },
        { id: 'sbed', n: 'In-law bedroom 2', r: [[0, 32, 14, 47]], f: 'plank', live: 1 },
        { id: 'sbath', n: 'Bath', r: [[0, 47, 8, 56]], f: 'tile', live: 1 },
        { id: 'sclo', n: 'Closet', r: [[8, 47, 14, 56]], f: 'plank', live: 1 },
        { id: 'storm', n: 'Storm room + storage', r: [[14, 32, 24, 42]], f: 'conc', live: 1 },
        { id: 'glaun', n: 'Laundry + towels', s: 'Laundry', r: [[14, 42, 20, 56]], f: 'tile', live: 1 },
        { id: 'rhall', n: 'Garden hall', s: 'Hall', r: [[20, 42, 24, 56]], f: 'plank', live: 1 },
        { id: 'lounge', n: 'Game + media lounge', r: [[0, 56, 24, 70]], f: 'plank', live: 1 },
        { id: 'stair', n: 'Stair', r: [[24, 24, 40, 28]], f: 'plank', live: 1, stair: 1 },
        { id: 'genkan', n: 'Genkan (entry)', s: 'Genkan', r: [[40, 24, 47, 29]], f: 'stone', live: 1 },
        { id: 'living', n: 'Gathering room', r: [[24, 28, 40, 46], [40, 29, 47, 46], [47, 34, 56, 46]], f: 'plank', live: 1, at: [36, 30.6] },
        { id: 'powder', n: 'Powder', r: [[47, 24, 51, 29]], f: 'tile', live: 1 },
        { id: 'shaft', n: 'Lift', s: 'Lift', r: [[51, 24, 56, 29]], f: 'plank', live: 1 },
        { id: 'mud', n: 'Mudroom', r: [[47, 29, 56, 34]], f: 'stone', live: 1 },
        { id: 'garage', n: 'Three-car garage', r: [[56, 0, 80, 34]], f: 'conc', at: [67, 11.6] },
        { id: 'pantry', n: 'Pantry', r: [[64, 34, 74, 41]], f: 'tile', live: 1 },
        { id: 'mech', n: 'Mechanical', r: [[74, 34, 80, 41]], f: 'conc', live: 1 },
        { id: 'kitchen', n: 'Kitchen', r: [[56, 41, 80, 54], [56, 34, 64, 41]], f: 'plank', live: 1, at: [62, 44.2] },
        { id: 'dining', n: 'Dining', r: [[56, 54, 80, 70]], f: 'plank', live: 1, at: [67.6, 67.6] }
      ],
      open: [['stair', 'living'], ['stair', 'genkan'], ['genkan', 'living'], ['living', 'kitchen'], ['kitchen', 'dining']],
      doors: [
        { o: 'h', at: 16, a: 10, b: 13.2, k: 'door', h: 'a', s: -1 }, { o: 'v', at: 14, a: 1, b: 4.2, k: 'door', h: 'a', s: 1 },
        { o: 'v', at: 14, a: 12, b: 15, k: 'door', h: 'b', s: 1 }, { o: 'v', at: 24, a: 28.4, b: 31.6, k: 'door', h: 'a', s: -1 },
        { o: 'h', at: 32, a: 9.4, b: 12.6, k: 'door', h: 'a', s: 1 }, { o: 'h', at: 32, a: 20.2, b: 23.4, k: 'vault', h: 'a', s: 1 },
        { o: 'h', at: 47, a: 2.4, b: 5.6, k: 'door', h: 'a', s: -1 }, { o: 'h', at: 47, a: 9.6, b: 12.6, k: 'pocket' }, { o: 'v', at: 24, a: 42.4, b: 45.6, k: 'door', h: 'a', s: -1 },
        { o: 'v', at: 20, a: 49.5, b: 52.5, k: 'pocket' }, { o: 'h', at: 56, a: 20.4, b: 23.6, k: 'open' },
        { o: 'v', at: 47, a: 25.2, b: 28.2, k: 'pocket' }, { o: 'v', at: 47, a: 29.4, b: 32.4, k: 'pocket' }, { o: 'h', at: 29, a: 52, b: 55, k: 'door', h: 'b', s: -1 },
        { o: 'v', at: 56, a: 29.4, b: 32.4, k: 'door', h: 'b', s: 1 }, { o: 'h', at: 41, a: 64.6, b: 67.8, k: 'pocket' },
        { o: 'h', at: 34, a: 75.4, b: 78.4, k: 'door', h: 'a', s: 1 },
        { o: 'v', at: 80, a: 1.4, b: 10.4, k: 'garage', lo: 0, hi: 8 }, { o: 'v', at: 80, a: 12.5, b: 21.5, k: 'garage', lo: 0, hi: 8 },
        { o: 'v', at: 80, a: 23.6, b: 32.6, k: 'garage', lo: 0, hi: 8 }, { o: 'h', at: 24, a: 42.4, b: 46, k: 'front', h: 'a', s: 1, lo: 0, hi: 8.6 }
      ],
      wins: [
        { o: 'h', at: 0, a: 2.5, b: 11.5, lo: 0.6, hi: 8.6 }, { o: 'v', at: 0, a: 2, b: 4.4, lo: 0.6, hi: 8.6 }, { o: 'v', at: 0, a: 11.4, b: 13.8, lo: 0.6, hi: 8.6 },
        { o: 'v', at: 24, a: 4, b: 7, lo: 5.8, hi: 8.6 }, { o: 'v', at: 0, a: 18, b: 30, lo: 0, hi: 8.6, k: 'slider' }, { o: 'v', at: 24, a: 18.4, b: 23, lo: 0.6, hi: 8.6 },
        { o: 'v', at: 0, a: 33.2, b: 35.2, lo: 0.6, hi: 8.6 }, { o: 'v', at: 0, a: 43.8, b: 46, lo: 0.6, hi: 8.6 }, { o: 'v', at: 0, a: 49, b: 52, lo: 5.8, hi: 8.6 },
        { o: 'h', at: 24, a: 25.5, b: 39, lo: 0.3, hi: 8.6 }, { o: 'h', at: 24, a: 40.6, b: 42, lo: 0, hi: 8.6 },
        { o: 'h', at: 24, a: 48, b: 50, lo: 5.8, hi: 8.6 }, { o: 'h', at: 46, a: 26.4, b: 45, lo: 0, hi: 8.8, k: 'slider' }, { o: 'h', at: 46, a: 47, b: 54.8, lo: 0.6, hi: 8.8 },
        { o: 'v', at: 56, a: 47.4, b: 53.6, lo: 0, hi: 8.8, k: 'slider' }, { o: 'v', at: 56, a: 56.4, b: 69, lo: 0, hi: 8.8, k: 'slider' },
        { o: 'h', at: 70, a: 59, b: 77, lo: 0.6, hi: 8.8 }, { o: 'v', at: 80, a: 58, b: 68, lo: 3.4, hi: 8.8 }, { o: 'v', at: 80, a: 44, b: 54, lo: 3.4, hi: 8.8 }
      ],
      furn: [
        ['bed', 0.5, 5.4, 7.3, 10.4, 'w'], ['stand', 0.5, 3.8, 2, 5.2], ['stand', 0.5, 10.6, 2, 12], ['tv', 13.6, 5.7, 13.8, 10.1, 5], ['shelf', 12.7, 6, 13.6, 9.8, 2.4],
        ['shower', 19.2, 0.4, 23.6, 4.4], ['wc', 14.4, 6.2, 16.7, 7.7], ['vanity', 18.4, 7, 23.6, 8.7], ['rod', 16, 9.3, 23.6, 10.4], ['rod', 22.6, 10.8, 23.7, 15.6],
        ['rod', 17.4, 14.6, 22.2, 15.7], ['rug', 12.6, 20.8, 21.4, 30.2], ['sofa', 13.4, 21.6, 20.4, 24.8, 's'], ['low', 15, 26.2, 19, 28], ['tv', 14.4, 31.55, 19.6, 31.75, 5],
        ['shelf', 14.2, 30.6, 19.8, 31.5, 1.6], ['counter', 14.6, 16.3, 22.4, 18.2], ['round', 3, 19.4, 6.6, 23], ['chair', 3, 26, 5.4, 28.4], ['bench', 14.4, 33.8, 16, 38.5],
        ['shelf', 14.4, 40.6, 23.6, 41.7, 7], ['shelf', 22.5, 34.2, 23.7, 40.4, 7], ['bed', 0.5, 37, 7.3, 42, 'w'], ['stand', 0.5, 35.4, 2, 36.8], ['stand', 0.5, 42.2, 2, 43.6],
        ['tv', 13.6, 37.3, 13.8, 41.7, 5], ['shelf', 12.7, 37.6, 13.6, 41.4, 2.4], ['shower', 0.4, 51.8, 5, 55.6], ['wc', 5.9, 52.6, 7.6, 54.9], ['vanity', 6, 48, 7.7, 51.8],
        ['rod', 8.3, 49.4, 9.4, 55.6], ['rod', 12.6, 49.4, 13.7, 55.6], ['shelf', 14.3, 42.4, 15.5, 47.2, 7], ['shelf', 18.6, 42.4, 19.7, 46.6, 7], ['counter', 14.4, 47.4, 16.6, 55.6], ['counter', 17.4, 53.6, 19.7, 55.6],
        ['rug', 8.5, 58.6, 17.5, 67.6], ['tv', 8.4, 56.25, 13.8, 56.45, 5], ['shelf', 8, 56.5, 14.2, 57.4, 1.6], ['low', 10.9, 60.6, 14.5, 62.6], ['sofa', 8.9, 64, 16.5, 67.2, 'n'],
        ['game', 3.1, 59.2, 6.8, 65.8], ['counter', 21.6, 62, 23.6, 69.4], ['fire', 24.25, 33.4, 25.8, 40.8], ['tv', 25.8, 34, 26, 40.2, 6], ['rug', 27.4, 32.6, 41, 43.6],
        ['sofa', 38.6, 33, 41.8, 41, 'e'], ['chair', 30, 41.4, 32.4, 43.8], ['chair', 33.6, 41.4, 36, 43.8], ['low', 32.3, 35.4, 36.7, 38.8], ['round', 58.4, 37.9, 61.6, 41.1],
        ['shelf', 48.3, 34.3, 54.7, 35.6, 3], ['bench', 33, 28.2, 39.7, 29.4], ['wc', 49.3, 24.5, 50.7, 26.6], ['vanity', 49.2, 27.2, 50.7, 28.7], ['shelf', 47.4, 32.5, 55.6, 33.8, 7],
        ['carx', 60, 2.8, 76, 9], ['carx', 60, 13.9, 76, 20.1], ['carx', 60, 25, 76, 31.2], ['shelf', 69, 39.7, 73.6, 40.8, 7], ['shelf', 72.7, 35.4, 73.8, 39.6, 7], ['shelf', 64.4, 34.2, 72.6, 35.3, 7],
        ['mech', 77.4, 36.6, 79.6, 38.8], ['mech', 74.4, 38.4, 76.8, 40.6], ['tall', 68.4, 41.3, 71.4, 43.5], ['counter', 71.4, 41.3, 79.7, 43.4], ['counter', 77.7, 43.4, 79.7, 53.4],
        ['counter', 57, 34.3, 63.7, 36], ['island', 60.6, 47.5, 73.6, 51.5], ['stool', 62, 51.8, 63.4, 53], ['stool', 65, 51.8, 66.4, 53], ['stool', 68, 51.8, 69.4, 53],
        ['stool', 71, 51.8, 72.4, 53], ['table', 61.6, 59.4, 73.2, 63], ['bench', 62.2, 57.6, 72.6, 58.7], ['bench', 62.2, 63.7, 72.6, 64.8], ['shelf', 78.3, 57, 79.7, 67, 3]
      ],
      /* main cable raceway */
      spine: [[[51.3, 28.6], [51.3, 30.4], [12, 30.4], [12, 13.6]], [[51.3, 30.4], [54, 36.4], [59, 36.4], [59, 64]], [[20.6, 42.6], [22, 43.8], [22, 62.8], [11, 62.8]]]
    },

    upper: {
      name: 'Upper floor', z: Z.upper, h: 9,
      rooms: [
        { id: 'study', n: 'Study', r: [[0, 0, 14, 20]], f: 'wood', live: 1 },
        { id: 'av', n: 'AV + server room', s: 'AV + server', r: [[14, 0, 24, 7]], f: 'conc', live: 1 },
        { id: 'laundry', n: 'Laundry', r: [[14, 7, 24, 15]], f: 'tile', live: 1 },
        { id: 'whall', n: 'Hall', r: [[14, 15, 24, 20], [20, 20, 24, 54]], f: 'wood', live: 1, at: [18.6, 17.4] },
        { id: 'store', n: 'Family storage', r: [[0, 20, 20, 29]], f: 'wood', live: 1 },
        { id: 'his', n: 'His closet', r: [[0, 29, 12, 39]], f: 'wood', live: 1 },
        { id: 'arm', n: 'Armory + valuables', r: [[12, 29, 20, 39]], f: 'conc', live: 1 },
        { id: 'pbath', n: 'Soaking bath + wet room', s: 'Soaking bath', r: [[0, 39, 11, 54]], f: 'tile', live: 1 },
        { id: 'hers', n: 'Her closet', r: [[11, 39, 20, 54]], f: 'wood', live: 1 },
        { id: 'pbed', n: 'Main bedroom', r: [[0, 54, 24, 70]], f: 'wood', live: 1 },
        { id: 'ustair', n: 'Stair', r: [[24, 24, 40, 28]], f: 'wood', live: 1, stair: 1 },
        { id: 'gallery', n: 'Gallery + window seat', s: 'Gallery', r: [[24, 28, 51, 33], [51, 29, 56, 33], [40, 24, 51, 28]], f: 'wood', live: 1, at: [38, 31.6] },
        { id: 'ushaft', n: 'Lift', s: 'Lift', r: [[51, 24, 56, 29]], f: 'wood', live: 1 },
        { id: 'void', n: 'Open to gathering room below', s: 'Open to below', r: [[24, 33, 56, 46]], f: 'wood', void: 1 },
        { id: 'ehall', n: 'Hall', r: [[56, 7, 60, 64]], f: 'wood', live: 1, at: [58, 37] },
        { id: 'batha', n: 'Kids’ bath', r: [[56, 0, 64, 7]], f: 'tile', live: 1 },
        { id: 'bathb', n: 'Kids’ bath', r: [[56, 64, 64, 70]], f: 'tile', live: 1 },
        { id: 'movie', n: 'Movie room', r: [[64, 0, 80, 14], [60, 10, 64, 14]], f: 'wood', live: 1, at: [72, 12] },
        { id: 'snack', n: 'Movie room closet', r: [[60, 7, 64, 10]], f: 'wood', live: 1 },
        { id: 'play', n: 'Playroom (later study room)', s: 'Playroom', r: [[64, 14, 80, 28], [60, 14, 64, 17]], f: 'wood', live: 1, at: [72.4, 21.4] },
        { id: 'playc', n: 'Toy storage', s: 'Toys', r: [[60, 17, 64, 23]], f: 'wood', live: 1 },
        { id: 'linen', n: 'Linen', r: [[60, 23, 64, 28]], f: 'wood', live: 1 },
        { id: 'k1', n: 'Kid’s room 1', r: [[64, 28, 80, 42], [60, 28, 64, 31]], f: 'wood', live: 1, at: [71, 34] },
        { id: 'k1c', n: 'Closet', r: [[60, 31, 64, 37]], f: 'wood', live: 1 },
        { id: 'sport', n: 'Bags + sports gear', s: 'Sports', r: [[60, 37, 64, 42]], f: 'wood', live: 1 },
        { id: 'k2', n: 'Kid’s room 2', r: [[64, 42, 80, 56], [60, 42, 64, 45]], f: 'wood', live: 1, at: [71, 48] },
        { id: 'k2c', n: 'Closet', r: [[60, 45, 64, 51]], f: 'wood', live: 1 },
        { id: 'kstore', n: 'Seasonal storage', s: 'Storage', r: [[60, 51, 64, 56]], f: 'wood', live: 1 },
        { id: 'k3', n: 'Kid’s room 3', r: [[64, 56, 80, 70], [60, 56, 64, 59]], f: 'wood', live: 1, at: [71, 63.6] },
        { id: 'k3c', n: 'Closet', r: [[60, 59, 64, 64]], f: 'wood', live: 1 }
      ],
      open: [['ustair', 'gallery'], ['whall', 'gallery'], ['gallery', 'ehall'], ['gallery', 'void']],
      doors: [
        { o: 'v', at: 14, a: 15.6, b: 18.6, k: 'door', h: 'b', s: -1 }, { o: 'v', at: 14, a: 2, b: 5, k: 'door', h: 'a', s: 1 }, { o: 'h', at: 15, a: 15, b: 18, k: 'pocket' },
        { o: 'v', at: 20, a: 23, b: 26, k: 'pocket' }, { o: 'h', at: 39, a: 0.8, b: 3.8, k: 'pocket' }, { o: 'v', at: 12, a: 32, b: 35.4, k: 'vault', h: 'a', s: 1 },
        { o: 'h', at: 54, a: 5.4, b: 8.4, k: 'pocket' }, { o: 'v', at: 11, a: 50, b: 53, k: 'pocket' },
        { o: 'h', at: 54, a: 20.5, b: 23.5, k: 'door', h: 'b', s: 1 }, { o: 'h', at: 29, a: 52, b: 55, k: 'door', h: 'b', s: -1 },
        { o: 'h', at: 7, a: 56.7, b: 59.4, k: 'door', h: 'a', s: 1 }, { o: 'h', at: 64, a: 56.7, b: 59.4, k: 'door', h: 'a', s: -1 },
        { o: 'v', at: 60, a: 10.8, b: 13.6, k: 'door', h: 'b', s: 1 }, { o: 'v', at: 64, a: 7.3, b: 9.7, k: 'pocket' }, { o: 'v', at: 60, a: 14.2, b: 16.9, k: 'door', h: 'a', s: 1 },
        { o: 'v', at: 64, a: 18.5, b: 21.5, k: 'pocket' }, { o: 'v', at: 60, a: 24, b: 27, k: 'pocket' }, { o: 'v', at: 60, a: 28.2, b: 30.9, k: 'door', h: 'a', s: 1 },
        { o: 'v', at: 64, a: 32.5, b: 35.5, k: 'pocket' }, { o: 'v', at: 60, a: 38, b: 41, k: 'pocket' }, { o: 'v', at: 60, a: 42.2, b: 44.9, k: 'door', h: 'a', s: 1 },
        { o: 'v', at: 64, a: 46.5, b: 49.5, k: 'pocket' }, { o: 'v', at: 60, a: 52, b: 55, k: 'pocket' }, { o: 'v', at: 60, a: 56.2, b: 58.9, k: 'door', h: 'a', s: 1 },
        { o: 'v', at: 64, a: 60, b: 63, k: 'pocket' }
      ],
      wins: [
        { o: 'h', at: 0, a: 2.5, b: 11.5, lo: 0.6, hi: 7.8 }, { o: 'v', at: 0, a: 5, b: 11, lo: 1.4, hi: 7.8 }, { o: 'v', at: 24, a: 9, b: 13, lo: 3.2, hi: 7.8 },
        { o: 'v', at: 24, a: 16, b: 22.4, lo: 0.6, hi: 7.8 }, { o: 'v', at: 0, a: 23, b: 26, lo: 5.6, hi: 7.8 }, { o: 'v', at: 0, a: 42.5, b: 49.5, lo: 2, hi: 7.8 },
        { o: 'v', at: 24, a: 47.4, b: 53, lo: 0.6, hi: 7.8 }, { o: 'h', at: 70, a: 3, b: 21, lo: 0.6, hi: 7.8 }, { o: 'v', at: 0, a: 55.8, b: 58, lo: 0.6, hi: 7.8 },
        { o: 'v', at: 0, a: 66, b: 68.2, lo: 0.6, hi: 7.8 }, { o: 'v', at: 24, a: 65.6, b: 69, lo: 0.6, hi: 7.8 }, { o: 'h', at: 24, a: 25.5, b: 39, lo: 0.6, hi: 7.8 },
        { o: 'h', at: 24, a: 41, b: 50, lo: 1.6, hi: 7.8 }, { o: 'h', at: 46, a: 26.4, b: 45, lo: 0.2, hi: 8.1 }, { o: 'h', at: 46, a: 47, b: 54.8, lo: 0.2, hi: 8.1 },
        { o: 'v', at: 56, a: 9, b: 13, lo: 0.6, hi: 7.8 }, { o: 'v', at: 56, a: 16, b: 22.4, lo: 0.6, hi: 7.8 }, { o: 'v', at: 56, a: 47.4, b: 53, lo: 0.6, hi: 7.8 },
        { o: 'v', at: 56, a: 58, b: 62, lo: 0.6, hi: 7.8 }, { o: 'v', at: 56, a: 2, b: 5, lo: 4.6, hi: 7.8 }, { o: 'h', at: 0, a: 68.5, b: 77.5, lo: 0.6, hi: 7.8 },
        { o: 'v', at: 80, a: 18, b: 24, lo: 1.4, hi: 7.8 }, { o: 'v', at: 80, a: 32, b: 38, lo: 1.4, hi: 7.8 }, { o: 'v', at: 80, a: 46, b: 52, lo: 1.4, hi: 7.8 },
        { o: 'v', at: 80, a: 60, b: 66, lo: 1.4, hi: 7.8 }, { o: 'h', at: 70, a: 66.5, b: 77, lo: 0.6, hi: 7.8 }, { o: 'v', at: 56, a: 65.4, b: 68.4, lo: 4.6, hi: 7.8 }
      ],
      furn: [
        ['table', 3.6, 3, 10.4, 5.8], ['chair', 5.8, 6.3, 8.2, 8.6], ['sofa', 0.6, 10, 3.6, 16.4, 'w'], ['low', 5, 11.8, 7, 14.8], ['shelf', 1, 18.6, 10.4, 19.7, 7.6],
        ['server', 18.6, 1.4, 20.5, 4.8], ['server', 21, 1.4, 22.9, 4.8], ['shelf', 16, 5.8, 23.6, 6.8, 5], ['counter', 14.4, 7.4, 16.8, 13], ['counter', 21.5, 7.4, 23.6, 14],
        ['shelf', 0.4, 20.4, 13.4, 21.7, 7], ['shelf', 0.4, 27.4, 19, 28.7, 7], ['rod', 0.4, 29.4, 11.4, 30.6], ['rod', 0.4, 31, 1.6, 37],
        ['rod', 5.4, 37.4, 11.4, 38.6], ['counter', 4.4, 32.6, 8.4, 35], ['safe', 17.4, 29.4, 19.7, 32.4], ['safe', 17.4, 32.8, 19.7, 35.8], ['shelf', 13.8, 37.4, 19.6, 38.6, 7],
        ['shelf', 12.6, 29.4, 16.8, 30.3, 7], ['tub', 0.8, 43, 3.8, 48.8], ['shower', 0.4, 49.6, 4.6, 53.6], ['vanity', 8.8, 40.5, 10.7, 49], ['wc', 5, 39.4, 6.5, 41.7],
        ['rod', 18.6, 39.5, 19.7, 53.4], ['rod', 13.2, 52.7, 16.1, 53.8], ['rod', 11.3, 39.5, 12.4, 49], ['counter', 14.4, 42, 16.6, 48], ['rug', 2, 57, 13, 67], ['bed', 0.5, 58.6, 7.4, 65.2, 'w'],
        ['stand', 0.5, 56.8, 2, 58.3], ['stand', 0.5, 65.5, 2, 67], ['tv', 23.55, 59.2, 23.75, 64.6, 4.8], ['shelf', 22.6, 59, 23.5, 64.8, 1.8], ['chair', 14, 65.8, 16.4, 68.2],
        ['chair', 17.6, 65.8, 20, 68.2], ['bench', 41.2, 24.4, 50.6, 26.2], ['tub', 61.2, 0.5, 63.7, 5.6], ['wc', 59.2, 0.5, 60.7, 2.7], ['vanity', 56.4, 0.5, 58.3, 4.4],
        ['tub', 61.2, 64.4, 63.7, 69.5], ['wc', 59.2, 67.3, 60.7, 69.5], ['vanity', 56.4, 66.2, 58.3, 69.5], ['rug', 65.8, 1.4, 77, 11], ['tv', 79.55, 2.2, 79.75, 11.2, 4.9],
        ['sofa', 69.9, 2.4, 73.1, 11, 'w'], ['sofa', 65.7, 2.4, 68.9, 11, 'w'], ['shelf', 60.4, 7.3, 61.6, 9.7, 7], ['rug', 67.6, 15.6, 77.4, 24], ['tv', 69.8, 14.25, 75.4, 14.45, 4.4],
        ['shelf', 69.4, 14.5, 75.8, 15.4, 1.6], ['sofa', 69, 19.4, 76, 22.6, 'n'], ['table', 66, 25, 75, 27.5], ['shelf', 78.4, 15, 79.7, 27, 2.2],
        ['bed', 73, 37.2, 79.6, 41.7, 'e'], ['table', 77.4, 30.6, 79.6, 35.8], ['shelf', 66, 40.6, 71, 41.7, 6], ['bed', 73, 51.2, 79.6, 55.7, 'e'], ['table', 77.4, 44.6, 79.6, 49.8],
        ['shelf', 66, 54.6, 71, 55.7, 6], ['bed', 73, 56.4, 79.6, 60.9, 'e'], ['table', 67, 67.4, 72.4, 69.6], ['shelf', 66, 56.3, 71, 57.4, 6], ['rod', 60.4, 17.4, 61.6, 22.6],
        ['rod', 60.4, 31.4, 61.6, 36.6], ['rod', 60.4, 45.4, 61.6, 50.6], ['rod', 60.4, 59.4, 61.6, 63.6], ['shelf', 62.5, 23.4, 63.7, 27.6, 7], ['shelf', 62.5, 37.4, 63.7, 41.6, 7],
        ['shelf', 62.5, 51.4, 63.7, 55.6, 7]
      ],
      /* main cable raceway */
      spine: [[[19, 3.4], [19, 17.5], [22, 17.5], [22, 56]], [[22, 30.4], [58, 30.4], [58, 9]], [[58, 30.4], [58, 62]], [[51.3, 28.6], [51.3, 30.4]], [[20.6, 42.6], [22, 42.6]]]
    }
  };

  /* ---------- walls are derived from the rooms, never typed twice ---------- */
  const area = r => r.reduce((s, q) => s + (q[2] - q[0]) * (q[3] - q[1]), 0);
  const inner = (L, id) => L.rooms.find(q => q.id === id);

  function grid(L) {
    const g = Array.from({ length: W }, () => Array(D).fill(''));
    for (const m of L.rooms) for (const q of m.r)
      for (let x = q[0]; x < q[2]; x++) for (let y = q[1]; y < q[3]; y++) {
        if (g[x][y]) throw Error(L.name + ': ' + g[x][y] + ' overlaps ' + m.id + ' at ' + x + ',' + y);
        g[x][y] = m.id;
      }
    return g;
  }

  function walls(L) {
    const g = grid(L), at = (x, y) => x < 0 || y < 0 || x >= W || y >= D ? '' : g[x][y], out = [];
    const isOpen = (p, q) => L.open.some(o => (o[0] === p && o[1] === q) || (o[0] === q && o[1] === p));
    const scan = (o, n, m, pair) => {
      for (let c = 0; c <= n; c++) {
        let run = null;
        for (let i = 0; i <= m; i++) {
          const [p, q] = i < m ? pair(c, i) : ['', ''];
          const kind = p === q || (p && q && isOpen(p, q)) ? '' : p && q ? 'int' : 'ext';
          const side = kind === 'ext' ? (p ? 1 : -1) : 0; // outward direction along the normal
          if (run && (run.kind !== kind || run.side !== side)) { out.push(run); run = null; }
          if (kind) { if (run) run.b = i + 1; else run = { o, at: c, a: i, b: i + 1, kind, side }; }
        }
        if (run) out.push(run);
      }
    };
    scan('v', W, D, (c, i) => [at(c - 1, i), at(c, i)]);
    scan('h', D, W, (c, i) => [at(i, c - 1), at(i, c)]);
    /* outside corners get wrapped by the wall thickness, inside corners do not */
    const free = (w, i) => w.o === 'v' ? !at(w.at - 1, i) && !at(w.at, i) : !at(i, w.at - 1) && !at(i, w.at);
    for (const w of out) { w.xa = w.kind === 'ext' && free(w, w.a - 1); w.xb = w.kind === 'ext' && free(w, w.b); }
    for (const w of out) w.op = [...L.doors.map(d => ({ ...d, door: 1 })), ...L.wins]
      .filter(p => p.o === w.o && p.at === w.at && p.a >= w.a - 1e-6 && p.b <= w.b + 1e-6).sort((p, q) => p.a - q.a);
    return out;
  }

  /* the garden, in the same feet as the house. room = the covered outdoor room between the back wings */
  const yard = {
    room: [25, 47, 55, 73], skylight: [27, 48, 53, 50.4], pool: [36, 81, 72, 96], ledge: [36, 81, 42, 96], spa: [74, 84, 80.5, 91], fall: [42, 96, 66, 97.4],
    lounge: [20.5, 79.5, 33.5, 93.5], bath: [-1, 80, 17, 91], gym: [-1, 91, 17, 112], lawn: [84, 72, 108, 116], fence: [-12, -46, 112, 120],
    furn: [
      ['ofire', 25, 48.6, 26.6, 55.6], ['tv', 26.6, 49.2, 26.8, 55, 6], ['rug', 28.6, 48.8, 41, 56.4], ['sofa', 37.4, 48.8, 40.6, 56.2, 'e'], ['chair', 29.6, 55.7, 32, 58.1], ['chair', 33.4, 55.7, 35.8, 58.1], ['low', 30.8, 50.8, 34.8, 54.2],
      ['okitchen', 25, 61.4, 27.6, 71], ['bar', 31.8, 62.4, 34.4, 70.4], ['stool', 35, 63, 36.3, 64.4], ['stool', 35, 65.8, 36.3, 67.2], ['stool', 35, 68.6, 36.3, 70],
      ['table', 43.4, 58.6, 47, 69.4], ['bench', 41.4, 59.2, 42.5, 68.8], ['bench', 47.9, 59.2, 49, 68.8]
    ],
    gymFurn: [['mat', 0, 92, 16.2, 111.2], ['tread', 9.6, 93, 15.8, 95.8], ['tread', 9.6, 97, 15.8, 99.8], ['rack', 3.4, 103.4, 7.8, 107.2], ['bench', 5, 103.8, 6.4, 106.8], ['shelf', 0, 94, 1.4, 108, 3], ['tv', -.05, 96, .1, 101.6, 6]]
  };
  const RISERS = [[51.3, 28.6], [20.6, 42.6]]; // vertical cable risers, stacked through both floors
  const api = { W, D, Z, RISERS, yard, levels, area, grid, walls, inner };
  if (typeof module !== 'undefined') module.exports = api; else root.H = api;
})(typeof self !== 'undefined' ? self : this);
