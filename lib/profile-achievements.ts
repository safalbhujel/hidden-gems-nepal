import { Award, Bookmark, Compass, MapPin, Mountain, Star } from 'lucide-react';

const levelGoals = [50, 150, 300, 500];

export function getExplorerAchievements({ shared, approved, saved = 0, reviews }: {
  shared: number;
  approved: number;
  saved?: number;
  reviews: number;
}) {
  const points = shared * 50 + approved * 50 + saved * 15 + reviews * 25;
  const level = 1 + levelGoals.filter((goal) => points >= goal).length;
  const badges = [
    { name: 'First place', hint: 'Share a place.', earned: shared >= 1, icon: Mountain },
    { name: 'Trip list', hint: 'Save 3 places.', earned: saved >= 3, icon: Bookmark },
    { name: 'On the map', hint: 'Get a place approved.', earned: approved >= 1, icon: MapPin },
    { name: 'First review', hint: 'Write a review.', earned: reviews >= 1, icon: Star },
    { name: 'Level 3', hint: 'Earn 150 points.', earned: level >= 3, icon: Compass },
    { name: 'Level 5', hint: 'Earn 500 points.', earned: level >= 5, icon: Award },
  ];

  return { points, level, nextGoal: levelGoals[level - 1], badges };
}
