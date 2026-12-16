import Reservation from '../models/Reservation.js';
import ParkingLot from '../models/ParkingLot.js';
import ParkingSlot from '../models/ParkingSlot.js';
import User from '../models/User.js';

export const getAnalyticsOverview = async (req, res, next) => {
  try {
    const [
      bookingSummaryAgg,
      slotStatusAgg,
      categoryAgg,
      dailyTrendAgg,
      popularLotsAgg,
      totalUsers,
      totalLots,
    ] = await Promise.all([
      Reservation.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            revenue: {
              $sum: {
                $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalAmount', 0],
              },
            },
          },
        },
      ]),
      ParkingSlot.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      Reservation.aggregate([
        { $match: { status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: '$vehicleCategory',
            bookings: { $sum: 1 },
            revenue: { $sum: '$totalAmount' },
            avgDuration: { $avg: '$durationHours' },
          },
        },
        { $sort: { revenue: -1 } },
      ]),
      Reservation.aggregate([
        {
          $match: {
            createdAt: {
              $gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
            },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
            },
            bookings: { $sum: 1 },
            revenue: {
              $sum: {
                $cond: [{ $ne: ['$status', 'cancelled'] }, '$totalAmount', 0],
              },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Reservation.aggregate([
        { $match: { status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: '$lot',
            bookings: { $sum: 1 },
            revenue: { $sum: '$totalAmount' },
            activeCount: {
              $sum: {
                $cond: [{ $in: ['$status', ['confirmed', 'checked_in']] }, 1, 0],
              },
            },
          },
        },
        {
          $lookup: {
            from: 'parkinglots',
            localField: '_id',
            foreignField: '_id',
            as: 'lotInfo',
          },
        },
        { $unwind: '$lotInfo' },
        {
          $project: {
            _id: 1,
            name: '$lotInfo.name',
            city: '$lotInfo.city',
            address: '$lotInfo.address',
            bookings: 1,
            revenue: 1,
            activeCount: 1,
          },
        },
        { $sort: { bookings: -1, revenue: -1 } },
        { $limit: 6 },
      ]),
      User.countDocuments({ role: 'user' }),
      ParkingLot.countDocuments({ isActive: true }),
    ]);

    const bookingStats = {
      confirmed: 0,
      checked_in: 0,
      completed: 0,
      cancelled: 0,
      totalBookings: 0,
      totalRevenue: 0,
    };

    for (const row of bookingSummaryAgg) {
      bookingStats[row._id] = row.count;
      bookingStats.totalBookings += row.count;
      bookingStats.totalRevenue += row.revenue;
    }

    const slotStats = {
      available: 0,
      reserved: 0,
      occupied: 0,
      maintenance: 0,
      totalSlots: 0,
      occupancyRate: 0,
    };

    for (const row of slotStatusAgg) {
      slotStats[row._id] = row.count;
      slotStats.totalSlots += row.count;
    }

    if (slotStats.totalSlots > 0) {
      const utilized = slotStats.reserved + slotStats.occupied;
      slotStats.occupancyRate = Number(((utilized / slotStats.totalSlots) * 100).toFixed(1));
    }

    res.json({
      success: true,
      data: {
        summary: {
          totalRevenue: Number(bookingStats.totalRevenue.toFixed(2)),
          totalBookings: bookingStats.totalBookings,
          activeBookings: bookingStats.confirmed + bookingStats.checked_in,
          checkedInNow: bookingStats.checked_in,
          completedBookings: bookingStats.completed,
          cancelledBookings: bookingStats.cancelled,
          totalUsers,
          totalLots,
          ...slotStats,
        },
        categoryBreakdown: categoryAgg.map((c) => ({
          category: c._id,
          bookings: c.bookings,
          revenue: Number(c.revenue.toFixed(2)),
          avgDuration: Number((c.avgDuration || 0).toFixed(1)),
        })),
        dailyTrend: dailyTrendAgg.map((d) => ({
          date: d._id,
          bookings: d.bookings,
          revenue: Number(d.revenue.toFixed(2)),
        })),
        popularLocations: popularLotsAgg,
      },
    });
  } catch (error) {
    next(error);
  }
};
