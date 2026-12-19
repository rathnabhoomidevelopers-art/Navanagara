import axios from "axios";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { getAuthToken, isSuperAdminPath } from "../utils/auth";
import { Header } from "./Header";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:3001";

export function MemberList() {
  const location = useLocation();
  // SuperAdmin-only actions (edit/delete) show only on /superadmin pages
  const isSuperAdmin = isSuperAdminPath(location.pathname);

  const headers = [
    "Date",
    "Member Name",
    "Seniority No",
    "Membership Type",
    "",
  ];
  const [Memberdetails, SetMemberDetails] = useState([]);
  const [selectedMember, setSelectedMember] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({});
  const [memberToDelete, setMemberToDelete] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Search by name, seniority no., mobile, membership type, project, email or application no.
  const q = searchQuery.trim().toLowerCase();
  const filteredMembers = q
    ? Memberdetails.filter((m) =>
        [
          m.name,
          m.seniority_no,
          m.mobile,
          m.membershiptype,
          m.projectname,
          m.email,
          m.applicationno,
        ].some((v) =>
          String(v ?? "")
            .toLowerCase()
            .includes(q),
        ),
      )
    : Memberdetails;

  useEffect(() => {
    axios
      .get(`${API_BASE}/members`)
      .then((response) => {
        SetMemberDetails(response.data.data || []);
      })
      .catch((err) => console.error("Unable to fetch the data", err));
  }, []);

  const handleViewDetails = (member) => {
    setSelectedMember(member);
    setEditData(member);
    setIsModalOpen(true);
    setIsEditing(false);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedMember(null);
    setIsEditing(false);
  };

  const handleEditChange = (e) => {
    setEditData({ ...editData, [e.target.name]: e.target.value });
  };

  const handleSave = async () => {
    try {
      await axios.put(
        `${API_BASE}/members/${selectedMember._id}`,
        editData,
        {
          headers: {
            Authorization: `Bearer ${getAuthToken()}`,
          },
        },
      );
      SetMemberDetails(
        Memberdetails.map((m) => (m._id === selectedMember._id ? editData : m)),
      );
      setSelectedMember(editData);
      setIsEditing(false);
      alert("Member updated successfully!");
    } catch (err) {
      console.error("Error updating member", err);
      alert("Failed to update member.");
    }
  };

  // Delete member — SuperAdmin only (backend also enforces this).
  // Receipts and site bookings of this member are kept.
  const handleDeleteMember = async () => {
    if (!memberToDelete) return;
    const id = memberToDelete._id;
    setDeletingId(id);
    try {
      await axios.delete(`${API_BASE}/members/${id}`, {
        headers: {
          Authorization: `Bearer ${getAuthToken()}`,
        },
      });
      SetMemberDetails((prev) => prev.filter((m) => m._id !== id));
      if (selectedMember?._id === id) closeModal();
      setMemberToDelete(null);
      alert("Member deleted successfully!");
    } catch (err) {
      console.error("Error deleting member", err);
      alert(
        err.response?.data?.message ||
          "Failed to delete member. Please try again.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const field = (label, name, value) => (
    <div className="border-b border-gray-200 pb-4">
      <dt className="inline font-semibold">{label}: </dt>
      {isEditing ? (
        <input
          name={name}
          value={editData[name] || ""}
          onChange={handleEditChange}
          className="border border-gray-300 rounded px-2 py-1 text-sm ml-1"
        />
      ) : (
        <dd className="inline font-normal">{value || "-"}</dd>
      )}
    </div>
  );

  return (
    <div>
      <Header />
      <div className="px-[50px] pt-[50px] flex justify-between items-center">
        <h1 className="font-semibold text-[24px]">All Member List</h1>

        {/* Search bar */}
        <div className="relative w-[340px]">
          <div className="relative">
            <input
              type="text"
              placeholder="Search name, seniority no., mobile..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-4 py-2 pr-10 border border-gray-300 rounded-lg text-[14px] focus:outline-none focus:ring-2 focus:ring-[#8356D6] focus:border-transparent"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                title="Clear search"
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            ) : (
              <svg
                className="absolute right-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            )}
          </div>
          {searchQuery && (
            <div className="absolute top-full mt-2 text-sm text-gray-600">
              Found {filteredMembers.length} result
              {filteredMembers.length !== 1 ? "s" : ""}
            </div>
          )}
        </div>
      </div>
      <div className="w-full max-w-[1120px] mx-auto p-6">
        <div className="overflow-hidden rounded-2xl shadow-lg">
          <table className="w-full">
            <thead>
              <tr className="bg-[#8356D6]">
                {headers.map((header, index) => (
                  <th
                    key={index}
                    className="px-6 py-4 text-start text-white font-semibold text-base tracking-wide"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white">
              {filteredMembers.map((member, rowIndex) => (
                <tr
                  key={rowIndex}
                  className="border-b border-gray-200 text-start text-[14px] hover:bg-purple-50 transition-colors duration-200"
                >
                  <td className="px-6 py-4 text-gray-700 font-medium">
                    {member.date
                      ? new Date(member.date).toLocaleDateString()
                      : "-"}
                  </td>
                  <td className="px-6 py-4 text-gray-700 font-medium">
                    {member.name || "-"}
                  </td>
                  <td className="px-6 py-4 text-gray-700 font-medium">
                    {member.seniority_no || "-"}
                  </td>
                  <td className="px-6 py-4 text-gray-700 font-medium">
                    {member.membershiptype || "-"}
                  </td>
                  <td className="pr-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleViewDetails(member)}
                        className="w-[170px] font-medium border-1 py-[6px] px-[10px] border-[#8356D6] rounded text-[14px] text-[#8356D6] hover:bg-[#8356D6] hover:text-white transition-colors duration-200"
                      >
                        View Details
                      </button>
                      {isSuperAdmin && (
                        <button
                          onClick={() => setMemberToDelete(member)}
                          disabled={deletingId === member._id}
                          title="Delete member"
                          className="font-medium border-1 py-[6px] px-[10px] border-red-500 rounded text-[14px] text-red-500 hover:bg-red-500 hover:text-white transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                          {deletingId === member._id ? "..." : "Delete"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {searchQuery && filteredMembers.length === 0 && (
            <div className="bg-white px-6 py-10 text-center text-gray-500 text-[14px]">
              No members match "{searchQuery}".
            </div>
          )}
          {Memberdetails.length === 0 && (
            <div className="p-6 text-center text-red-600">Not found.</div>
          )}
        </div>
      </div>

      {isModalOpen && selectedMember && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
          onClick={closeModal}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-[900px] max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 pb-4 flex justify-between items-center">
              <button
                onClick={closeModal}
                className="flex items-center gap-2 text-[#8356D6] border border-[#8356D6] px-4 py-2 rounded-full hover:bg-purple-50 transition-colors"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 19l-7-7 7-7"
                  />
                </svg>
                <span className="font-medium">Back to Member List</span>
              </button>

              {/* Delete/Edit/Save buttons - only for superadmin */}
              {isSuperAdmin && (
                <div className="flex gap-2">
                  {!isEditing && (
                    <button
                      onClick={() => setMemberToDelete(selectedMember)}
                      className="border border-red-500 text-red-500 px-5 py-2 rounded-full font-semibold hover:bg-red-500 hover:text-white transition-colors"
                    >
                      Delete
                    </button>
                  )}
                  {isEditing ? (
                    <>
                      <button
                        onClick={handleSave}
                        className="bg-[#7C66CA] text-white px-4 py-2 rounded-full font-semibold hover:opacity-90"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setIsEditing(false)}
                        className="border border-gray-400 text-gray-600 px-4 py-2 rounded-full font-semibold hover:bg-gray-100"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => setIsEditing(true)}
                      className="bg-gradient-to-r from-[#FFFF00] via-[#7158B6] to-[#7158B6] text-white px-6 py-2 rounded-full font-semibold hover:opacity-90"
                    >
                      Edit
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 pb-6">
              <div className="bg-white border border-gray-200 rounded-2xl p-6">
                <div className="flex justify-between items-start">
                  <h2 className="text-2xl font-semibold">Member Details</h2>
                  <div className="w-16 h-16 bg-gray-200 rounded-full overflow-hidden flex items-center justify-center">
                    {selectedMember.image ? (
                      <img
                        src={selectedMember.image}
                        alt="Member"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <svg
                        className="w-10 h-10 text-gray-400"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
                          clipRule="evenodd"
                        />
                      </svg>
                    )}
                  </div>
                </div>

                <dl className="flex gap-[70px] mb-6 pb-6 border-b border-gray-200">
                  <div className="flex items-center gap-1">
                    <img
                      src="/images/person_1.svg"
                      alt="Person icon"
                      className="pb-1"
                    />
                    <div className="flex">
                      <dt className="text-[#8356D6] font-medium text-[16px]">
                        Name:
                      </dt>
                      &nbsp;
                      <dd className="font-semibold text-[16px] text-[#595757]">
                        {selectedMember.name || "-"}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <img
                      src="/images/assignment_ind.png"
                      alt="ID icon"
                      className="pb-1"
                    />
                    <div className="flex">
                      <dt className="text-[#8356D6] font-medium text-[16px]">
                        Seniority No:
                      </dt>
                      &nbsp;
                      <dd className="font-semibold text-[16px] text-[#595757]">
                        {selectedMember.seniority_no || "-"}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <img
                      src="/images/call.svg"
                      alt="Phone icon"
                      className="pb-1"
                    />
                    <div className="flex">
                      <dt className="text-[#8356D6] font-medium text-[16px]">
                        Mobile:
                      </dt>
                      &nbsp;
                      <dd className="font-semibold text-[16px] text-[#595757]">
                        {selectedMember.mobile || "-"}
                      </dd>
                    </div>
                  </div>
                </dl>

                <dl className="grid grid-cols-2 gap-x-12 gap-y-6">
                  {field(
                    "Application Number",
                    "applicationno",
                    selectedMember.applicationno,
                  )}
                  {field(
                    "Membership Type",
                    "membershiptype",
                    selectedMember.membershiptype,
                  )}
                  {field(
                    "Project Name",
                    "projectname",
                    selectedMember.projectname,
                  )}
                  {field(
                    "Membership Transaction ID",
                    "membership_transactionid",
                    selectedMember.membership_transactionid,
                  )}
                  {field(
                    "Membership Bank",
                    "membership_bank",
                    selectedMember.membership_bank,
                  )}
                  {field(
                    "Membership Branch",
                    "membership_branch",
                    selectedMember.membership_branch,
                  )}
                  {field(
                    "Membership Day",
                    "membershipday",
                    selectedMember.membershipday,
                  )}
                  {field(
                    "Membership Fees",
                    "membershipfees",
                    selectedMember.membershipfees,
                  )}
                  {field("Email", "email", selectedMember.email)}
                  {field(
                    "DOB",
                    "dob",
                    selectedMember.dob
                      ? new Date(selectedMember.dob).toLocaleDateString()
                      : "-",
                  )}
                  {field(
                    "Adhar Number",
                    "aadharnumber",
                    selectedMember.aadharnumber,
                  )}
                  {field(
                    "Birth Place",
                    "birthplace",
                    selectedMember.birthplace,
                  )}
                  {field(
                    "Alternate Mobile Number",
                    "alternatemobile",
                    selectedMember.alternatemobile,
                  )}
                  {field(
                    "Alternate Email",
                    "alternateemail",
                    selectedMember.alternateemail,
                  )}
                  {field(
                    "Permanent Address",
                    "permanentaddress",
                    selectedMember.permanentaddress,
                  )}
                  {field(
                    "Correspondence Address",
                    "correspondenceaddress",
                    selectedMember.correspondenceaddress,
                  )}
                  {field(
                    "Nominee Name",
                    "nomineename",
                    selectedMember.nomineename,
                  )}
                  {field(
                    "Nominee Mobile Number",
                    "nomineenumber",
                    selectedMember.nomineenumber,
                  )}
                  {field(
                    "Nominee Age",
                    "nomineeage",
                    selectedMember.nomineeage,
                  )}
                  {field(
                    "Nominee Relationship",
                    "nomineerelationship",
                    selectedMember.nomineerelationship,
                  )}
                  <div className="border-b border-gray-200 pb-4 col-span-2">
                    <dt className="inline font-semibold">Nominee Address: </dt>
                    {isEditing ? (
                      <input
                        name="nomineeaddress"
                        value={editData.nomineeaddress || ""}
                        onChange={handleEditChange}
                        className="border border-gray-300 rounded px-2 py-1 text-sm ml-1 w-full mt-1"
                      />
                    ) : (
                      <dd className="inline font-normal">
                        {selectedMember.nomineeaddress || "-"}
                      </dd>
                    )}
                  </div>
                </dl>

                {/* Documents Section */}
                {(selectedMember.aadharcard || selectedMember.pancard || selectedMember.applicationdoc) && (
                  <div className="mt-6 pt-6 border-t border-gray-200">
                    <h3 className="text-[16px] font-semibold text-gray-800 mb-4">
                      📄 Uploaded Documents
                    </h3>
                    <div className="grid grid-cols-3 gap-4">
                      {/* Aadhar Card */}
                      {selectedMember.aadharcard ? (
                        <a
                          href={selectedMember.aadharcard}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                          className="flex flex-col items-center gap-2 p-4 border-2 border-dashed border-[#8356D6] rounded-xl hover:bg-purple-50 transition-colors group"
                        >
                          <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center group-hover:bg-purple-200 transition-colors">
                            <svg className="w-5 h-5 text-[#8356D6]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <span className="text-sm font-semibold text-[#8356D6] text-center">Aadhar Card</span>
                          <span className="text-xs text-gray-400 flex items-center gap-1">
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                            </svg>
                            Download
                          </span>
                        </a>
                      ) : (
                        <div className="flex flex-col items-center gap-2 p-4 border-2 border-dashed border-gray-200 rounded-xl opacity-50">
                          <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <span className="text-sm font-semibold text-gray-400 text-center">Aadhar Card</span>
                          <span className="text-xs text-gray-300">Not uploaded</span>
                        </div>
                      )}

                      {/* PAN Card */}
                      {selectedMember.pancard ? (
                        <a
                          href={selectedMember.pancard}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                          className="flex flex-col items-center gap-2 p-4 border-2 border-dashed border-[#8356D6] rounded-xl hover:bg-purple-50 transition-colors group"
                        >
                          <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center group-hover:bg-purple-200 transition-colors">
                            <svg className="w-5 h-5 text-[#8356D6]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <span className="text-sm font-semibold text-[#8356D6] text-center">PAN Card</span>
                          <span className="text-xs text-gray-400 flex items-center gap-1">
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                            </svg>
                            Download
                          </span>
                        </a>
                      ) : (
                        <div className="flex flex-col items-center gap-2 p-4 border-2 border-dashed border-gray-200 rounded-xl opacity-50">
                          <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <span className="text-sm font-semibold text-gray-400 text-center">PAN Card</span>
                          <span className="text-xs text-gray-300">Not uploaded</span>
                        </div>
                      )}

                      {/* Application PDF */}
                      {selectedMember.applicationdoc ? (
                        <a
                          href={selectedMember.applicationdoc}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                          className="flex flex-col items-center gap-2 p-4 border-2 border-dashed border-[#8356D6] rounded-xl hover:bg-purple-50 transition-colors group"
                        >
                          <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center group-hover:bg-purple-200 transition-colors">
                            <svg className="w-5 h-5 text-[#8356D6]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                          </div>
                          <span className="text-sm font-semibold text-[#8356D6] text-center">Application PDF</span>
                          <span className="text-xs text-gray-400 flex items-center gap-1">
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                            </svg>
                            Download
                          </span>
                        </a>
                      ) : (
                        <div className="flex flex-col items-center gap-2 p-4 border-2 border-dashed border-gray-200 rounded-xl opacity-50">
                          <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                          </div>
                          <span className="text-sm font-semibold text-gray-400 text-center">Application PDF</span>
                          <span className="text-xs text-gray-300">Not uploaded</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

              </div>
            </div>
          </div>
        </div>
      )}

      {memberToDelete && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60] p-4"
          onClick={() => !deletingId && setMemberToDelete(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-[440px] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-semibold text-gray-800 mb-2">
              Delete this member?
            </h3>
            <p className="text-gray-600 text-sm mb-4">
              This permanently removes the membership and the member's login
              and cannot be undone. Their receipts and site bookings will be
              kept.
            </p>
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-gray-700 mb-6 space-y-1">
              <div>
                <span className="font-semibold">Name:</span>{" "}
                {memberToDelete.name || "-"}
              </div>
              <div>
                <span className="font-semibold">Seniority No:</span>{" "}
                {memberToDelete.seniority_no || "-"}
              </div>
              <div>
                <span className="font-semibold">Membership Type:</span>{" "}
                {memberToDelete.membershiptype || "-"}
              </div>
              <div>
                <span className="font-semibold">Mobile:</span>{" "}
                {memberToDelete.mobile || "-"}
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setMemberToDelete(null)}
                disabled={!!deletingId}
                className="border border-gray-400 text-gray-600 px-5 py-2 rounded-full font-semibold hover:bg-gray-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteMember}
                disabled={!!deletingId}
                className="bg-red-500 text-white px-5 py-2 rounded-full font-semibold hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deletingId ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}