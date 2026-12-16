export const load = ({ params }: { params: { id: string } }) => {
  return {
    orderRecordId: params.id
  };
};
