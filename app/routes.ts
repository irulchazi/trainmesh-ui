import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  index("routes/dashboard.tsx"),
  route("activities", "routes/activities.tsx"),
  route("calendar", "routes/calendar.tsx"),
  route("performance", "routes/performance.tsx"),
  route("performance/race-prediction", "routes/race-prediction.tsx"),
  route("performance/pace-calculator", "routes/pace-calculator.tsx"),
  route("hall-of-fame", "routes/hall-of-fame.tsx"),
  route("activities/:activityId", "routes/activity-detail.tsx"),
  route("sources", "routes/sources.tsx"),
] satisfies RouteConfig;
