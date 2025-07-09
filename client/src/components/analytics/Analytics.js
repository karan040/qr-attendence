import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { FiBarChart, FiTrendingUp, FiUsers, FiCalendar, FiMapPin } from 'react-icons/fi';
import toast from 'react-hot-toast';
import Loading from '../common/Loading';
import './Analytics.css';

const Analytics = () => {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('7d');

  useEffect(() => {
    fetchAnalytics();
  }, [id, timeRange]);

  const fetchAnalytics = async () => {
    try {
      const [eventResponse, analyticsResponse] = await Promise.all([
        fetch(`/api/events/${id}`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }),
        fetch(`/api/analytics/event/${id}?timeRange=${timeRange}`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        })
      ]);

      if (eventResponse.ok) {
        const eventData = await eventResponse.json();
        setEvent(eventData.event);
      }

      if (analyticsResponse.ok) {
        const analyticsData = await analyticsResponse.json();
        setAnalytics(analyticsData);
      }
    } catch (error) {
      toast.error('Error fetching analytics data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <Loading />;
  if (!event) return <div>Event not found</div>;

  return (
    <div className="analytics">
      <div className="analytics-header">
        <div>
          <h1>{event.title} - Analytics</h1>
          <p>Comprehensive analytics and insights for your event</p>
        </div>
        <select value={timeRange} onChange={(e) => setTimeRange(e.target.value)}>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
          <option value="90d">Last 90 Days</option>
          <option value="1y">Last Year</option>
        </select>
      </div>

      <div className="analytics-overview">
        <div className="overview-card">
          <FiUsers />
          <div>
            <h3>Total Registrations</h3>
            <span>{analytics?.overview?.totalRegistrations || 0}</span>
          </div>
        </div>
        <div className="overview-card">
          <FiBarChart />
          <div>
            <h3>Check-in Rate</h3>
            <span>{analytics?.overview?.checkInRate || 0}%</span>
          </div>
        </div>
        <div className="overview-card">
          <FiTrendingUp />
          <div>
            <h3>Growth Rate</h3>
            <span>{analytics?.overview?.growthRate || 0}%</span>
          </div>
        </div>
        <div className="overview-card">
          <FiCalendar />
          <div>
            <h3>Avg. Attendance</h3>
            <span>{analytics?.overview?.avgAttendance || 0}</span>
          </div>
        </div>
      </div>

      <div className="analytics-grid">
        <div className="analytics-card">
          <h3>Registration Trends</h3>
          <div className="chart-placeholder">
            <FiBarChart size={48} />
            <p>Registration trends over time</p>
            <p>Chart component would be integrated here</p>
          </div>
        </div>

        <div className="analytics-card">
          <h3>Check-in Patterns</h3>
          <div className="chart-placeholder">
            <FiTrendingUp size={48} />
            <p>Check-in patterns and timing</p>
            <p>Chart component would be integrated here</p>
          </div>
        </div>

        <div className="analytics-card">
          <h3>Geographic Distribution</h3>
          <div className="chart-placeholder">
            <FiMapPin size={48} />
            <p>Attendee locations and heatmap</p>
            <p>Map component would be integrated here</p>
          </div>
        </div>

        <div className="analytics-card">
          <h3>Demographics</h3>
          <div className="chart-placeholder">
            <FiUsers size={48} />
            <p>Attendee demographics breakdown</p>
            <p>Chart component would be integrated here</p>
          </div>
        </div>
      </div>

      <div className="analytics-details">
        <div className="details-card">
          <h3>Top Performing Metrics</h3>
          <div className="metrics-list">
            {analytics?.topMetrics?.map((metric, index) => (
              <div key={index} className="metric-item">
                <div className="metric-info">
                  <h4>{metric.name}</h4>
                  <p>{metric.description}</p>
                </div>
                <div className="metric-value">
                  <span>{metric.value}</span>
                  <small>{metric.change > 0 ? '+' : ''}{metric.change}%</small>
                </div>
              </div>
            )) || (
              <div className="no-data">
                <p>No metrics available</p>
              </div>
            )}
          </div>
        </div>

        <div className="details-card">
          <h3>Recent Activity</h3>
          <div className="activity-list">
            {analytics?.recentActivity?.map((activity, index) => (
              <div key={index} className="activity-item">
                <div className="activity-icon">
                  {activity.type === 'check-in' && <FiUsers />}
                  {activity.type === 'registration' && <FiCalendar />}
                  {activity.type === 'qr-scan' && <FiBarChart />}
                </div>
                <div className="activity-content">
                  <p>{activity.description}</p>
                  <small>{new Date(activity.timestamp).toLocaleString()}</small>
                </div>
              </div>
            )) || (
              <div className="no-data">
                <p>No recent activity</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="analytics-insights">
        <h3>AI-Powered Insights</h3>
        <div className="insights-grid">
          {analytics?.insights?.map((insight, index) => (
            <div key={index} className="insight-card">
              <div className="insight-header">
                <span className={`insight-type ${insight.type}`}>
                  {insight.type}
                </span>
                <span className="insight-confidence">
                  {insight.confidence}% confidence
                </span>
              </div>
              <h4>{insight.title}</h4>
              <p>{insight.description}</p>
              {insight.recommendation && (
                <div className="insight-recommendation">
                  <strong>Recommendation:</strong> {insight.recommendation}
                </div>
              )}
            </div>
          )) || (
            <div className="no-data">
              <p>No insights available yet</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Analytics; 