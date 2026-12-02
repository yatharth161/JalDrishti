export function countByField(field) {
  return {
    $group: {
      _id: `$${field}`,
      count: { $sum: 1 },
    },
  };
}
