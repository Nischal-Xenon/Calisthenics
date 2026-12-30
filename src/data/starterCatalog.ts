/**
 * The bundled starter subset of the exercise catalog.
 *
 * GENERATED FILE — do not edit by hand.
 * Regenerate with:  bun run scripts/generate_starter_subset.ts
 *
 * The canonical catalog lives in Supabase (`public.exercises`) and is
 * fetched at runtime; only this small subset (the root exercise of every
 * movement pattern) is bundled so the app is never completely empty.
 */

import { Exercise } from './exerciseTypes';

export const STARTER_EXERCISES: Exercise[] = [
  {
    "exercise_id": "wrist_01_gentle_circles",
    "name": "Gentle Wrist Circles",
    "movement_pattern": "wrist_prep",
    "level": 1,
    "difficulty_tier": "easy",
    "base_xp": 15,
    "primary_muscles": [
      "wrist_flexors",
      "wrist_extensors"
    ],
    "secondary_muscles": [
      "forearms"
    ],
    "equipment_required": [
      "none"
    ],
    "prerequisite_ids": [],
    "joint_friendly_alt_ids": [],
    "contraindication_tags": [],
    "is_straight_arm_tendon_intensive": false,
    "age_safe_under_18": true,
    "mastery_criteria": {
      "sets": 2,
      "reps": 10,
      "hold_seconds": null,
      "rest_seconds": 30,
      "tempo": "slow_controlled"
    },
    "skip_test_description": "Perform 10 smooth, pain-free circles in each direction with zero clicking or sharp discomfort.",
    "form_guide": {
      "breathing": "Breathe normally and keep shoulders relaxed.",
      "setup_steps": [
        "Interlace fingers softly or keep hands in loose fists in front of your chest.",
        "Keep elbows gently bent near your ribs."
      ],
      "execution_cues": [
        "Trace slow, full circles through the wrists without moving your shoulders.",
        "Reverse direction after completing the target reps."
      ],
      "muscles_to_feel": "Gentle warmth around the wrists and forearms.",
      "avoid_feeling": "Sharp pinching, numbness, or joint pain."
    },
    "common_mistakes": [
      {
        "mistake_id": "rushing_circles",
        "title": "Spinning wrists too fast",
        "why_it_matters": "Fast momentum skips tight end-ranges where joints need warming up.",
        "fix": "Take about 2 full seconds per circle.",
        "broken_joints": [
          "wrist"
        ]
      },
      {
        "mistake_id": "shrugging_shoulders",
        "title": "Shrugging shoulders up toward ears",
        "why_it_matters": "Creates unnecessary neck tension during a simple warm-up.",
        "fix": "Drop shoulders down and keep elbows steady.",
        "broken_joints": [
          "shoulder",
          "neck"
        ]
      }
    ],
    "animation": {
      "view": "front",
      "prop": "floor",
      "cycle_ms": 2200,
      "highlight_joints": [
        "wrist"
      ],
      "keyframes": [
        {
          "t": 0,
          "shoulder": 15,
          "elbow": 85,
          "wrist": -25,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 0.25,
          "shoulder": 15,
          "elbow": 85,
          "wrist": 0,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 0.5,
          "shoulder": 15,
          "elbow": 85,
          "wrist": 25,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 0.75,
          "shoulder": 15,
          "elbow": 85,
          "wrist": 0,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 1,
          "shoulder": 15,
          "elbow": 85,
          "wrist": -25,
          "hip": 180,
          "knee": 180
        }
      ],
      "mistake_animations": [
        {
          "mistake_id": "shrugging_shoulders",
          "highlight_joints": [
            "shoulder",
            "neck"
          ],
          "override": {
            "shoulder": 35
          }
        }
      ]
    }
  },
  {
    "exercise_id": "push_01_wall_pushup",
    "name": "Wall Push-ups",
    "movement_pattern": "push",
    "level": 1,
    "difficulty_tier": "easy",
    "base_xp": 15,
    "primary_muscles": [
      "pectoralis_major",
      "triceps_brachii"
    ],
    "secondary_muscles": [
      "anterior_deltoid",
      "serratus_anterior",
      "rectus_abdominis"
    ],
    "equipment_required": [
      "wall"
    ],
    "prerequisite_ids": [],
    "joint_friendly_alt_ids": [
      "wrist_03_scapular_pushup"
    ],
    "contraindication_tags": [
      "wrist_pain"
    ],
    "is_straight_arm_tendon_intensive": false,
    "age_safe_under_18": true,
    "mastery_criteria": {
      "sets": 3,
      "reps": 15,
      "hold_seconds": null,
      "rest_seconds": 60,
      "tempo": "2-1-1-0"
    },
    "skip_test_description": "Perform 3 controlled sets of 15 full-range wall push-ups keeping a straight body line.",
    "form_guide": {
      "breathing": "Inhale leaning toward the wall, exhale pushing back.",
      "setup_steps": [
        "Stand about an arm's length from a wall with feet hip-width apart.",
        "Place palms flat at chest height, slightly wider than shoulders."
      ],
      "execution_cues": [
        "Keep elbows angled roughly 45 degrees from your torso.",
        "Lower your chest smoothly toward the wall, pause, then press back to straight arms."
      ],
      "muscles_to_feel": "Chest, front shoulders, and back of the arms.",
      "avoid_feeling": "Lower back sagging or sharp wrist pinching."
    },
    "common_mistakes": [
      {
        "mistake_id": "hips_sagging",
        "title": "Hips dropping toward the wall first",
        "why_it_matters": "Loses core tension and strains the lower back.",
        "fix": "Squeeze glutes and move your whole body like a rigid board.",
        "broken_joints": [
          "hip",
          "lower_back"
        ]
      },
      {
        "mistake_id": "elbows_flared",
        "title": "Flaring elbows straight out to 90 degrees",
        "why_it_matters": "Increases unnecessary stress on the front of the shoulder.",
        "fix": "Tuck elbows closer to a 45-degree angle.",
        "broken_joints": [
          "shoulder",
          "elbow"
        ]
      }
    ],
    "animation": {
      "view": "side",
      "prop": "wall",
      "cycle_ms": 2400,
      "highlight_joints": [],
      "keyframes": [
        {
          "t": 0,
          "shoulder": -75,
          "elbow": 180,
          "wrist": 100,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 0.45,
          "shoulder": -45,
          "elbow": 95,
          "wrist": 90,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 0.65,
          "shoulder": -45,
          "elbow": 95,
          "wrist": 90,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 1,
          "shoulder": -75,
          "elbow": 180,
          "wrist": 100,
          "hip": 180,
          "knee": 180
        }
      ],
      "mistake_animations": [
        {
          "mistake_id": "hips_sagging",
          "highlight_joints": [
            "hip",
            "lower_back"
          ],
          "override": {
            "hip": 152
          }
        }
      ]
    }
  },
  {
    "exercise_id": "pull_01_band_pull_apart",
    "name": "Band Pull-aparts",
    "movement_pattern": "pull",
    "level": 1,
    "difficulty_tier": "easy",
    "base_xp": 15,
    "primary_muscles": [
      "posterior_deltoid",
      "middle_trapezius",
      "rhomboids"
    ],
    "secondary_muscles": [
      "rotator_cuff"
    ],
    "equipment_required": [
      "resistance_band"
    ],
    "prerequisite_ids": [],
    "joint_friendly_alt_ids": [
      "pull_02_wall_slide"
    ],
    "contraindication_tags": [],
    "is_straight_arm_tendon_intensive": false,
    "age_safe_under_18": true,
    "mastery_criteria": {
      "sets": 3,
      "reps": 15,
      "hold_seconds": null,
      "rest_seconds": 45,
      "tempo": "2-1-1-1"
    },
    "skip_test_description": "Perform 3 sets of 15 slow band pull-aparts with zero lower-back arching or shoulder shrugging.",
    "form_guide": {
      "breathing": "Exhale as you pull the band apart, inhale returning slowly.",
      "setup_steps": [
        "Hold a light resistance band straight out at chest height, palms facing down.",
        "Stand tall with ribs tucked and glutes lightly engaged."
      ],
      "execution_cues": [
        "Pull hands apart smoothly by squeezing your shoulder blades together.",
        "Control the band back to the front without letting it snap."
      ],
      "muscles_to_feel": "Back of the shoulders and upper middle back.",
      "avoid_feeling": "Upper neck shrugging or lower back arching."
    },
    "common_mistakes": [
      {
        "mistake_id": "arching_back",
        "title": "Arching the lower back to pull farther",
        "why_it_matters": "Cheats the rear delts and compresses the lumbar spine.",
        "fix": "Brace your abs and keep your ribcage stacked over your pelvis.",
        "broken_joints": [
          "lower_back",
          "hip"
        ]
      },
      {
        "mistake_id": "shrugging",
        "title": "Shrugging shoulders up toward ears",
        "why_it_matters": "Overworks the upper traps instead of mid traps and rear delts.",
        "fix": "Think about sliding shoulder blades back and slightly down.",
        "broken_joints": [
          "shoulder",
          "neck"
        ]
      }
    ],
    "animation": {
      "view": "front",
      "prop": "floor",
      "cycle_ms": 2400,
      "highlight_joints": [
        "shoulder"
      ],
      "keyframes": [
        {
          "t": 0,
          "shoulder": 85,
          "elbow": 175,
          "wrist": 180,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 0.45,
          "shoulder": 15,
          "elbow": 175,
          "wrist": 180,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 0.65,
          "shoulder": 15,
          "elbow": 175,
          "wrist": 180,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 1,
          "shoulder": 85,
          "elbow": 175,
          "wrist": 180,
          "hip": 180,
          "knee": 180
        }
      ],
      "mistake_animations": [
        {
          "mistake_id": "arching_back",
          "highlight_joints": [
            "lower_back"
          ],
          "override": {
            "hip": 162
          }
        }
      ]
    }
  },
  {
    "exercise_id": "pull_02_wall_slide",
    "name": "Wall Slides",
    "movement_pattern": "pull",
    "level": 1,
    "difficulty_tier": "easy",
    "base_xp": 15,
    "primary_muscles": [
      "lower_trapezius",
      "serratus_anterior"
    ],
    "secondary_muscles": [
      "rotator_cuff",
      "middle_trapezius"
    ],
    "equipment_required": [
      "wall"
    ],
    "prerequisite_ids": [],
    "joint_friendly_alt_ids": [
      "pull_01_band_pull_apart"
    ],
    "contraindication_tags": [
      "shoulder_impingement"
    ],
    "is_straight_arm_tendon_intensive": false,
    "age_safe_under_18": true,
    "mastery_criteria": {
      "sets": 2,
      "reps": 10,
      "hold_seconds": null,
      "rest_seconds": 45,
      "tempo": "3-1-2-0"
    },
    "skip_test_description": "Perform 2 sets of 10 slow wall slides keeping lower back flat against the wall.",
    "form_guide": {
      "breathing": "Exhale slowly sliding arms overhead, inhale lowering back down.",
      "setup_steps": [
        "Stand with upper back and head against a wall, feet slightly forward.",
        "Bend knees gently so your lower back rests comfortably near the wall."
      ],
      "execution_cues": [
        "Place elbows and backs of hands as close to the wall as comfortable.",
        "Slide arms upward smoothly without flaring your ribs."
      ],
      "muscles_to_feel": "Lower shoulder-blade area and light shoulder stretch.",
      "avoid_feeling": "Pinching at the top of the shoulder."
    },
    "common_mistakes": [
      {
        "mistake_id": "rib_flare",
        "title": "Flaring ribs and arching off the wall",
        "why_it_matters": "Fakes overhead mobility using the lower back.",
        "fix": "Stop sliding upward before your ribs lift off the wall.",
        "broken_joints": [
          "lower_back"
        ]
      }
    ],
    "animation": {
      "view": "front",
      "prop": "wall",
      "cycle_ms": 3000,
      "highlight_joints": [
        "shoulder"
      ],
      "keyframes": [
        {
          "t": 0,
          "shoulder": 35,
          "elbow": 90,
          "wrist": 180,
          "hip": 170,
          "knee": 165
        },
        {
          "t": 0.5,
          "shoulder": 135,
          "elbow": 150,
          "wrist": 180,
          "hip": 170,
          "knee": 165
        },
        {
          "t": 1,
          "shoulder": 35,
          "elbow": 90,
          "wrist": 180,
          "hip": 170,
          "knee": 165
        }
      ],
      "mistake_animations": [
        {
          "mistake_id": "rib_flare",
          "highlight_joints": [
            "lower_back"
          ],
          "override": {
            "hip": 150
          }
        }
      ]
    }
  },
  {
    "exercise_id": "pull_04_dead_hang",
    "name": "Active/Passive Bar Dead Hang",
    "movement_pattern": "pull",
    "level": 2,
    "difficulty_tier": "easy",
    "base_xp": 15,
    "primary_muscles": [
      "forearms",
      "grip"
    ],
    "secondary_muscles": [
      "latissimus_dorsi",
      "shoulder_stabilizers"
    ],
    "equipment_required": [
      "pullup_bar"
    ],
    "prerequisite_ids": [],
    "joint_friendly_alt_ids": [
      "pull_01_band_pull_apart"
    ],
    "contraindication_tags": [
      "shoulder_impingement",
      "elbow_tendonitis"
    ],
    "is_straight_arm_tendon_intensive": false,
    "age_safe_under_18": true,
    "mastery_criteria": {
      "sets": 3,
      "reps": null,
      "hold_seconds": 30,
      "rest_seconds": 60,
      "tempo": "isometric"
    },
    "skip_test_description": "Hold a calm, pain-free bar hang for 3 sets of 30 seconds with a full thumb-wrapped grip.",
    "form_guide": {
      "breathing": "Take slow, deep belly breaths while hanging.",
      "setup_steps": [
        "Grip the bar shoulder-width apart with thumbs wrapped around.",
        "Step off gently into a hang—keep toes on a box if shoulders feel tight."
      ],
      "execution_cues": [
        "Avoid swinging by keeping core lightly braced.",
        "Step down softly when time ends rather than dropping suddenly."
      ],
      "muscles_to_feel": "Grip/forearms and a gentle lengthening through the sides.",
      "avoid_feeling": "Pinching inside the shoulder or sharp elbow pain."
    },
    "common_mistakes": [
      {
        "mistake_id": "swinging_body",
        "title": "Swinging or flailing feet",
        "why_it_matters": "Adds jerky torque to shoulders and grip.",
        "fix": "Settle into a still hang before starting your timer.",
        "broken_joints": [
          "hip",
          "shoulder"
        ]
      }
    ],
    "animation": {
      "view": "side",
      "prop": "bar",
      "cycle_ms": 2000,
      "highlight_joints": [
        "wrist",
        "shoulder"
      ],
      "keyframes": [
        {
          "t": 0,
          "shoulder": -175,
          "elbow": 180,
          "wrist": 180,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 0.5,
          "shoulder": -175,
          "elbow": 180,
          "wrist": 180,
          "hip": 176,
          "knee": 175
        },
        {
          "t": 1,
          "shoulder": -175,
          "elbow": 180,
          "wrist": 180,
          "hip": 180,
          "knee": 180
        }
      ],
      "mistake_animations": [
        {
          "mistake_id": "swinging_body",
          "highlight_joints": [
            "hip"
          ],
          "override": {
            "hip": 148
          }
        }
      ]
    }
  },
  {
    "exercise_id": "core_01_dead_bug",
    "name": "Dead Bug",
    "movement_pattern": "core",
    "level": 1,
    "difficulty_tier": "easy",
    "base_xp": 15,
    "primary_muscles": [
      "transverse_abdominis",
      "rectus_abdominis"
    ],
    "secondary_muscles": [
      "iliopsoas",
      "internal_obliques"
    ],
    "equipment_required": [
      "none"
    ],
    "prerequisite_ids": [],
    "joint_friendly_alt_ids": [],
    "contraindication_tags": [],
    "is_straight_arm_tendon_intensive": false,
    "age_safe_under_18": true,
    "mastery_criteria": {
      "sets": 3,
      "reps": 8,
      "hold_seconds": null,
      "rest_seconds": 45,
      "tempo": "2-1-2-0"
    },
    "skip_test_description": "Perform 3 sets of 8 slow alternating reps per side with your lower back staying flat against the floor.",
    "form_guide": {
      "breathing": "Exhale slowly as arm and leg extend away; inhale returning to center.",
      "setup_steps": [
        "Lie on your back with arms straight up toward the ceiling and knees bent at 90 degrees over hips.",
        "Gently press your lower back flat against the floor."
      ],
      "execution_cues": [
        "Slowly extend one leg and the opposite arm toward the floor.",
        "Stop before your lower back lifts off the mat, then return smoothly."
      ],
      "muscles_to_feel": "Deep front core working to keep your back flat.",
      "avoid_feeling": "Lower back arching or neck straining."
    },
    "common_mistakes": [
      {
        "mistake_id": "lower_back_arch",
        "title": "Lower back popping up off the floor",
        "why_it_matters": "Means the hip flexors took over from deep core control.",
        "fix": "Only extend the leg halfway until you can keep your back flat.",
        "broken_joints": [
          "lower_back",
          "hip"
        ]
      }
    ],
    "animation": {
      "view": "side",
      "prop": "floor",
      "cycle_ms": 2800,
      "highlight_joints": [
        "lower_back"
      ],
      "keyframes": [
        {
          "t": 0,
          "shoulder": -90,
          "elbow": 180,
          "wrist": 180,
          "hip": 90,
          "knee": 90
        },
        {
          "t": 0.5,
          "shoulder": -160,
          "elbow": 180,
          "wrist": 180,
          "hip": 165,
          "knee": 170
        },
        {
          "t": 1,
          "shoulder": -90,
          "elbow": 180,
          "wrist": 180,
          "hip": 90,
          "knee": 90
        }
      ],
      "mistake_animations": [
        {
          "mistake_id": "lower_back_arch",
          "highlight_joints": [
            "lower_back"
          ],
          "override": {
            "hip": 185
          }
        }
      ]
    }
  },
  {
    "exercise_id": "legs_01_glute_bridge",
    "name": "Glute Bridge",
    "movement_pattern": "legs",
    "level": 1,
    "difficulty_tier": "easy",
    "base_xp": 15,
    "primary_muscles": [
      "gluteus_maximus",
      "hamstrings"
    ],
    "secondary_muscles": [
      "spinal_erectors",
      "rectus_abdominis"
    ],
    "equipment_required": [
      "none"
    ],
    "prerequisite_ids": [],
    "joint_friendly_alt_ids": [],
    "contraindication_tags": [],
    "is_straight_arm_tendon_intensive": false,
    "age_safe_under_18": true,
    "mastery_criteria": {
      "sets": 3,
      "reps": 15,
      "hold_seconds": null,
      "rest_seconds": 60,
      "tempo": "2-1-1-1"
    },
    "skip_test_description": "Perform 3 sets of 15 controlled glute bridges pausing 1 second at the top without arching the lower back.",
    "form_guide": {
      "breathing": "Exhale squeezing hips up, inhale lowering gently.",
      "setup_steps": [
        "Lie on your back with knees bent and feet flat, hip-width apart.",
        "Arms rest comfortably beside your hips."
      ],
      "execution_cues": [
        "Drive through your heels to lift hips until knees, hips, and shoulders form a straight line.",
        "Squeeze glutes at the top for 1 second before lowering."
      ],
      "muscles_to_feel": "Glutes and back of thighs.",
      "avoid_feeling": "Pinching in the lower back."
    },
    "common_mistakes": [
      {
        "mistake_id": "hyperextending_back",
        "title": "Over-arching the lower back at the top",
        "why_it_matters": "Trades glute activation for lumbar compression.",
        "fix": "Stop once hips align with knees and shoulders; tuck tailbone slightly.",
        "broken_joints": [
          "lower_back",
          "hip"
        ]
      }
    ],
    "animation": {
      "view": "side",
      "prop": "floor",
      "cycle_ms": 2600,
      "highlight_joints": [
        "hip"
      ],
      "keyframes": [
        {
          "t": 0,
          "shoulder": 0,
          "elbow": 180,
          "wrist": 180,
          "hip": 115,
          "knee": 75
        },
        {
          "t": 0.45,
          "shoulder": 0,
          "elbow": 180,
          "wrist": 180,
          "hip": 180,
          "knee": 90
        },
        {
          "t": 0.65,
          "shoulder": 0,
          "elbow": 180,
          "wrist": 180,
          "hip": 180,
          "knee": 90
        },
        {
          "t": 1,
          "shoulder": 0,
          "elbow": 180,
          "wrist": 180,
          "hip": 115,
          "knee": 75
        }
      ],
      "mistake_animations": [
        {
          "mistake_id": "hyperextending_back",
          "highlight_joints": [
            "lower_back"
          ],
          "override": {
            "hip": 200
          }
        }
      ]
    }
  },
  {
    "exercise_id": "legs_02_assisted_squat",
    "name": "Box / Assisted Sit-to-Stand Squat",
    "movement_pattern": "legs",
    "level": 1,
    "difficulty_tier": "easy",
    "base_xp": 15,
    "primary_muscles": [
      "quadriceps",
      "gluteus_maximus"
    ],
    "secondary_muscles": [
      "adductors",
      "hamstrings"
    ],
    "equipment_required": [
      "elevated_surface"
    ],
    "prerequisite_ids": [],
    "joint_friendly_alt_ids": [
      "legs_01_glute_bridge"
    ],
    "contraindication_tags": [
      "knee_pain"
    ],
    "is_straight_arm_tendon_intensive": false,
    "age_safe_under_18": true,
    "mastery_criteria": {
      "sets": 3,
      "reps": 12,
      "hold_seconds": null,
      "rest_seconds": 60,
      "tempo": "2-1-1-0"
    },
    "skip_test_description": "Perform 3 sets of 12 smooth sit-to-stand reps touching a chair lightly without collapsing backward.",
    "form_guide": {
      "breathing": "Inhale sitting back toward the chair, exhale standing tall.",
      "setup_steps": [
        "Stand just in front of a sturdy chair with feet slightly wider than hip-width.",
        "Toes point out slightly for comfortable hip depth."
      ],
      "execution_cues": [
        "Push hips back and bend knees so knees track in line with your toes.",
        "Tap the surface lightly and stand smoothly back up."
      ],
      "muscles_to_feel": "Front thighs (quads) and glutes.",
      "avoid_feeling": "Sharp pain inside the knee or heels lifting off the floor."
    },
    "common_mistakes": [
      {
        "mistake_id": "collapsing_down",
        "title": "Plopping down hard onto the chair",
        "why_it_matters": "Skips the eccentric strengthening phase.",
        "fix": "Control the last few inches like you're hovering over a glass seat.",
        "broken_joints": [
          "knee",
          "hip"
        ]
      }
    ],
    "animation": {
      "view": "side",
      "prop": "box",
      "cycle_ms": 2600,
      "highlight_joints": [],
      "keyframes": [
        {
          "t": 0,
          "shoulder": -10,
          "elbow": 180,
          "wrist": 180,
          "hip": 180,
          "knee": 180
        },
        {
          "t": 0.45,
          "shoulder": -75,
          "elbow": 180,
          "wrist": 180,
          "hip": 80,
          "knee": 100
        },
        {
          "t": 0.65,
          "shoulder": -75,
          "elbow": 180,
          "wrist": 180,
          "hip": 80,
          "knee": 100
        },
        {
          "t": 1,
          "shoulder": -10,
          "elbow": 180,
          "wrist": 180,
          "hip": 180,
          "knee": 180
        }
      ],
      "mistake_animations": [
        {
          "mistake_id": "collapsing_down",
          "highlight_joints": [
            "knee"
          ],
          "override": {
            "hip": 75,
            "knee": 75
          }
        }
      ]
    }
  },
  {
    "exercise_id": "legs_04_tibialis_raise",
    "name": "Wall Tibialis Raise",
    "movement_pattern": "legs",
    "level": 2,
    "difficulty_tier": "easy",
    "base_xp": 15,
    "primary_muscles": [
      "tibialis_anterior"
    ],
    "secondary_muscles": [
      "ankle_stabilizers"
    ],
    "equipment_required": [
      "wall"
    ],
    "prerequisite_ids": [],
    "joint_friendly_alt_ids": [],
    "contraindication_tags": [],
    "is_straight_arm_tendon_intensive": false,
    "age_safe_under_18": true,
    "mastery_criteria": {
      "sets": 2,
      "reps": 15,
      "hold_seconds": null,
      "rest_seconds": 45,
      "tempo": "2-1-2-0"
    },
    "skip_test_description": "Perform 2 sets of 15 controlled shin raises with back resting flat against the wall.",
    "form_guide": {
      "breathing": "Steady breathing throughout.",
      "setup_steps": [
        "Lean your upper back and glutes against a wall with heels 1–2 feet forward.",
        "Keep legs straight without locking knees hard."
      ],
      "execution_cues": [
        "Pull your toes smoothly upward toward your shins.",
        "Pause 1 second at the top, then lower toes with control."
      ],
      "muscles_to_feel": "Front of the shins.",
      "avoid_feeling": "Lower back strain or jerky ankle drops."
    },
    "common_mistakes": [
      {
        "mistake_id": "bending_knees",
        "title": "Bending knees to lift toes",
        "why_it_matters": "Takes work away from the tibialis anterior.",
        "fix": "Keep legs straight and step feet slightly closer to the wall if too hard.",
        "broken_joints": [
          "knee"
        ]
      }
    ],
    "animation": {
      "view": "side",
      "prop": "wall",
      "cycle_ms": 2400,
      "highlight_joints": [],
      "keyframes": [
        {
          "t": 0,
          "shoulder": 0,
          "elbow": 180,
          "wrist": 180,
          "hip": 175,
          "knee": 180
        },
        {
          "t": 0.5,
          "shoulder": 0,
          "elbow": 180,
          "wrist": 180,
          "hip": 175,
          "knee": 180
        },
        {
          "t": 1,
          "shoulder": 0,
          "elbow": 180,
          "wrist": 180,
          "hip": 175,
          "knee": 180
        }
      ],
      "mistake_animations": [
        {
          "mistake_id": "bending_knees",
          "highlight_joints": [
            "knee"
          ],
          "override": {
            "knee": 150
          }
        }
      ]
    }
  },
];
