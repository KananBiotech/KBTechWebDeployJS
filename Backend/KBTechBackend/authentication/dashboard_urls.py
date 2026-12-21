from django.urls import path
from .dashboard_views import (
    farmer_activities,
    farmer_activity_detail,
    get_weather_report,
    reverse_geocode,
)

urlpatterns = [
    path("weather/", get_weather_report, name="dashboard_weather"),
    path("reverse-geocode/", reverse_geocode, name="dashboard_reverse_geocode"),
    path("activities/", farmer_activities, name="farmer_activities"),
    path("activities/<str:activity_id>/", farmer_activity_detail, name="farmer_activity_detail"),
]
